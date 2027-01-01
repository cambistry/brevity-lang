// `File`, a service of the host (notes/file-and-dir-are-host-services-2026-11-29.md): a
// program says `use File`, and `File(path)` asks the host for the representative of that
// path. Every actor reaches the same one for a path, a Brevity program or a `.mjs` actor
// beside it, so the writes through it are serialised and its watchers see every change,
// through it or on disk.
//
// A path keeps its extension: `./` and `../` from the file that names it, `/` from the file
// system's root (notes/file-and-dir-absolute-paths-2026-12-16.md). A representative holds the
// file's bytes and answers:
//
//   read            (text, version): null, null for a missing file
//   write!(t, if:)  "ok", or "conflict" when the file's version isn't `if` (null: absent)
//   delete!(if:)    "ok", or "conflict" as for write!; deleting a missing file is "ok"
//   $set(t)         an unconditional write of the whole text (`f <-- t`): its reply, the
//                   address written, typed `*Text`
//   $set.(t)        the same write, one-way (`f <- t`): nothing is replied
//   $as Text        the text
//   created_at, modified, path   its metadata: ISO-8601 times, its absolute path
//   $sub on read    the text and version now, then on every change (null, null once deleted)
//   $sub. on read   every change, and nothing now
//   $unsub on read  the end of that subscription, by its id: nothing is replied
//
// A version is a hash of the content: an mtime is too coarse, and the hash also catches a
// writer outside the host (an editor, git).
import { readFileSync, writeFileSync, renameSync, statSync, existsSync, mkdirSync, unlinkSync, watch } from 'fs';
import { createHash } from 'crypto';
import { dirname, basename, join, resolve, sep } from 'path';
import { _bv_text_esc, _bv_text_unesc, _bv_reply_of, _bv_args_of, _bv_op_tys } from '../src/codegen/javascript/runtime/wire.js';
import { unionOf, optionalOf } from '../src/type_enc.js';

const MAYBE = unionOf(['Text', null]);

export const document = {
  public: { $new: ['=f', { args: 'Text', re: ['&', ':'], writes: false }] },
  instance: {
    public: {
      read: ['=f', { re: ['=', MAYBE, MAYBE], writes: false }],
      'write!': ['=f', { args: ['=', 'Text', { if: optionalOf(MAYBE) }], re: 'Text', writes: true }],
      'delete!': ['=f', { args: { if: optionalOf(MAYBE) }, re: 'Text', writes: true }],
      $set: ['=f', { args: 'Text', re: '*Text', writes: true }],
      '$set.': ['=f', { args: 'Text', writes: true }],
      $as: ['=f', { re: MAYBE, writes: false }],
      created_at: ['=f', { re: MAYBE, writes: false }],
      modified: ['=f', { re: MAYBE, writes: false }],
      path: ['=f', { re: MAYBE, writes: false }],
    },
  },
};

const tagOf = (v) => (v === null ? 'null' : 'Text');
export { tagOf };
// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/wire-text-and-addresses-2026-11-27.md):
// what File sends, it escapes; what it's sent, it unescapes. A file holds plain text.
export const wireText = (t) => (typeof t === 'string' ? _bv_text_esc(t) : t);
export const diskText = (t) => (typeof t === 'string' ? _bv_text_unesc(t) : t);
const RECHECK_MS = 250;
const versionOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

// The host's File service. `post` sends a message from it; `onRead(path)`, if given, hears each
// read from disk; `read(path)` reads one (a test's can remove the file first).
export function createFiles({ post, onRead, read = readFileSync }) {
  const byPath = new Map();   // absolute path → representative
  const byId = new Map();     // id → representative
  const listeners = [];       // told of each path whose content changes (a Dir)
  // A reply says where it's from: the address it answers (notes/from-names-the-sending-scope-2026-11-29.md).
  // Its values, one of them bare (notes/wire-one-slot-inside-2026-12-10.md).
  const reply = (msg, re) => post({ id: msg.id, ..._bv_reply_of(re, re.map(tagOf)), to: msg.fr, fr: msg.to });
  const fail = (msg, why) => post({ id: msg.id, ex: { [opName(msg)]: why }, to: msg.fr, fr: msg.to });

  // `$unsub` ends the subscription it names by its id, its \`to\` and its sender, and
  // carries nothing else: that one is dropped and nothing is said back. One that isn't
  // held isn't there.
  const unsub = (subs, msg) => {
    const at = Array.isArray(msg.op) || 'ty' in msg ? -1 : subs.findIndex((s) => s.id === msg.id && s.to === msg.fr && s.at === msg.to);
    if (at < 0) return fail(msg, 'unhandled');
    subs.splice(at, 1);
    return undefined;
  };

  function representative(abs) {
    if (byPath.has(abs)) return byPath.get(abs);
    const rep = { id: String(byId.size + 1), abs, subs: [], last: undefined, watcher: null };
    byPath.set(abs, rep);
    byId.set(rep.id, rep);
    return rep;
  }

  // The file as it is: read again only when its stat says it changed (its size, its change
  // time to the nanosecond, its inode), so a file read twice unchanged is read once.
  const current = (rep) => {
    let st;
    const missing = () => { rep.seen = null; return { text: null, version: null }; };
    try { st = statSync(rep.abs, { bigint: true }); } catch { return missing(); }
    const stamp = `${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
    if (rep.seen?.stamp === stamp) return rep.seen.now;
    // Gone since its stat (a checkout, a stash): missing, as one gone before it is.
    let bytes;
    try { bytes = read(rep.abs); } catch (err) { if (err?.code === 'ENOENT') return missing(); throw err; }
    onRead?.(rep.abs);
    const now = { text: bytes.toString('utf8'), version: versionOf(bytes) };
    rep.seen = { stamp, now };
    return now;
  };

  // Each watcher hears the file's text and version now, and again whenever it changes.
  // A Dir is told each time, whatever this file last saw: it keeps versions of its own, and a
  // change made outside (\`git checkout\`) reaches it by its own watch, not through here.
  const changed = (rep) => {
    const { text, version } = current(rep);
    for (const l of listeners) l(rep.abs);
    if (version === rep.last) return;
    rep.last = version;
    for (const s of rep.subs) post({ id: s.id, re: [wireText(text), version], ty: [tagOf(text), tagOf(version)], to: s.to, fr: s.at });
  };
  const watchDisk = (rep) => {
    if (rep.watcher) return;
    const dir = dirname(rep.abs);
    mkdirSync(dir, { recursive: true });
    // The folder, not the file: an editor writes a new file and renames it over the old.
    rep.watcher = watch(dir, (_event, name) => { if (name == null || name === basename(rep.abs)) changed(rep); });
    rep.watcher.unref?.();
    // A watch can miss a change made in its first moments (FSEvents starts late on macOS), so
    // the file is looked at once more just after.
    rep.recheck = setTimeout(() => changed(rep), RECHECK_MS);
    rep.recheck.unref?.();
  };

  // Whole or not at all: written beside the file under a dot name, then renamed over it, so a
  // reader never sees it half written.
  const write = (rep, text) => {
    mkdirSync(dirname(rep.abs), { recursive: true });
    const tmp = join(dirname(rep.abs), `.${basename(rep.abs)}.${process.pid}.tmp`);
    writeFileSync(tmp, text);
    renameSync(tmp, rep.abs);
    changed(rep);
  };

  const meta = (rep, name) => {
    if (!existsSync(rep.abs)) return null;
    if (name === 'path') return rep.abs.split(sep).join('/');
    const st = statSync(rep.abs);
    return (name === 'created_at' ? st.birthtime : st.mtime).toISOString();
  };

  // A message to `File` (rest: []) or to a representative (`File:<id>`, `File:<id>:read`).
  function receive(msg, fromFile, rest) {
    const op = opName(msg);
    if (rest.length === 0) {
      if (op !== '$new') return fail(msg, 'unhandled');
      const [[path]] = msg.op;
      if (typeof path !== 'string' || !/^(\.\.?\/|\/)/.test(path)) return fail(msg, 'path');
      const abs = resolve(dirname(fromFile), path);
      const rep = representative(abs);
      return post({ id: msg.id, re: `#<File:${rep.id}>`, ty: 'File', to: msg.fr, fr: msg.to });
    }
    const rep = byId.get(String(rest[0]));
    if (!rep) return fail(msg, 'unhandled');
    return receiveAt(rep, msg, fromFile, rest[1]);
  }

  // A message to a representative, or to its `member` (`read`, for `$sub`).
  function receiveAt(rep, msg, fromFile, member) {
    const op = opName(msg);
    if (member !== undefined) {
      if (member !== 'read' || (op !== '$sub' && op !== '$sub.' && op !== '$unsub')) return fail(msg, 'unhandled');
      if (op === '$unsub') return unsub(rep.subs, msg);
      rep.subs.push({ id: msg.id, to: msg.fr, at: msg.to });
      watchDisk(rep);
      const { text, version } = current(rep);
      rep.last = version;
      return op === '$sub.' ? undefined : reply(msg, [wireText(text), version]);
    }
    switch (op) {
      case 'read': { const { text, version } = current(rep); return reply(msg, [wireText(text), version]); }
      case '$as': return reply(msg, [wireText(current(rep).text)]);
      // A write (notes/writes-are-one-way-2026-12-07.md): `$set` replies the address it
      // wrote, `$set.` nothing.
      case '$set': { const [[text]] = msg.op; write(rep, diskText(text)); return post({ id: msg.id, re: `#<${msg.to}>`, ty: '*Text', to: msg.fr, fr: msg.to }); }
      case '$set.': { const [[text]] = msg.op; write(rep, diskText(text)); return undefined; }
      case 'write!': {
        const [text, named = {}] = _bv_args_of(msg.op[0], _bv_op_tys(msg)?.[0]);
        if ('if' in named && named.if !== current(rep).version) return reply(msg, ['conflict']);
        write(rep, diskText(text));
        return reply(msg, ['ok']);
      }
      case 'delete!': {
        const named = Array.isArray(msg.op) ? msg.op[0]?.[0] ?? {} : {};
        if ('if' in named && named.if !== current(rep).version) return reply(msg, ['conflict']);
        if (existsSync(rep.abs)) unlinkSync(rep.abs);
        changed(rep);
        return reply(msg, ['ok']);
      }
      case 'created_at': case 'modified': case 'path': return reply(msg, [wireText(meta(rep, op))]);
      default: return fail(msg, 'unhandled');
    }
  }

  return {
    receive,
    // The representative of an absolute path, and a message to it: a Dir's entries are these.
    at: representative,
    receiveAt,
    current,
    unsub,
    onChange: (l) => listeners.push(l),
    close: () => { for (const rep of byId.values()) { clearTimeout(rep.recheck); rep.watcher?.close(); } },
  };
}

// The op's name: the last element of an op chain (`[args, 'write!']`, `[['Text'], '$as']`).
export function opName(msg) {
  return Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : msg.op;
}
