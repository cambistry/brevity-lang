// `Dir`, a service of the host beside `File` (notes/dir-names-entries-and-path-2026-12-01.md):
// `Dir(glob)` asks the host for the representative of a collection of files. Every actor
// naming the same glob, from wherever it is, reaches the same one.
//
// A glob is `*` (any name, or part of one) and `**` (any depth of folders), a path as File
// takes one: `./` and `../` from the file that names it, `/` from the file system's root. Its
// **base** is its longest leading folder with no wildcard, and a **key** is a matching
// file's path from the base, extension and all: `../tickets/**/*.md` keys `a/b/x.md`.
//
//   $new(glob)        the address, and `path`
//   names             the keys, sorted
//   path              the base, its absolute path
//   $sub.             (key, text) for every change to an entry, text null once it's deleted;
//                     a change has no value now, so a \`$sub\` to it fails
//   names $sub        the keys now, then on every create, delete or rename
//   names $sub.       every create, delete or rename, and nothing now
//   $unsub            the end of either subscription, by its id: nothing is replied
//   [key]             the entry: the File representative of that path, answering as one
//
// A key the glob can't match is no entry: a message to it fails with `key`. Writing an
// entry creates the folders its key names.
import { readdirSync, statSync, existsSync, mkdirSync, watch } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import { opName, wireText, document as FILE } from './file.mjs';
import { genericOf } from '../src/type_enc.js';
import { _bv_reply_of } from '../src/codegen/javascript/runtime/wire.js';

// The listing's type, and its tag on the wire.
// A List of Text: its tag, `ty`'s, and its type as the document writes it.
const TEXTS = genericOf('List', ['Text']);
const TEXTS_TYPE = ['List', 'Text'];

export const document = {
  public: { $new: ['=f', { args: 'Text', re: ['=', ['&', ':'], { path: 'Text' }], writes: false }] },
  instance: {
    public: {
      names: ['=f', { re: TEXTS_TYPE, writes: false }],
      path: ['=f', { re: 'Text', writes: false }],
    },
    // Every entry, `:[key]`: a File.
    ':[*]': FILE.instance,
  },
};

const WILD = /[*]/;
const RECHECK_MS = 250;

// A glob's segments after its base, as one pattern for a key.
function keyPattern(segments) {
  const parts = segments.map((seg, i) => {
    const last = i === segments.length - 1;
    if (seg === '**') return last ? '.*' : '(?:[^/]+/)*';
    // A `*` leading a segment doesn't match a leading `.`, as a shell's doesn't: a dot file
    // (a write's temp file, `.inbox.1234.tmp`) is no entry.
    const one = (seg.startsWith('*') ? '(?!\\.)' : '') + seg.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*');
    return last ? one : `${one}/`;
  });
  return new RegExp(`^${parts.join('')}$`);
}

// A key names a file under the base: no empty, `.` or `..` segment, and the glob matches it.
const fits = (dir, key) => typeof key === 'string' && key.split('/').every(s => s !== '' && s !== '.' && s !== '..') && dir.pattern.test(key);

// The host's Dir service, over its File service `files` (wire/file.mjs).
export function createDirs({ post, files }) {
  const byGlob = new Map();   // absolute base + pattern → representative
  const byId = new Map();     // id → representative
  // A reply says where it's from: the address it answers; a push, the one subscribed to.
  // A reply's values, one of them bare (notes/wire-one-slot-inside-2026-12-10.md).
  const reply = (msg, re, ty) => post({ id: msg.id, ..._bv_reply_of(re, ty), to: msg.fr, fr: msg.to });
  const fail = (msg, why) => post({ id: msg.id, ex: { [opName(msg)]: why }, to: msg.fr, fr: msg.to });
  const push = (s, re, ty) => post({ id: s.id, ..._bv_reply_of(re, ty), to: s.to, fr: s.at });

  function representative(base, rest) {
    const key = `${base}\u0000${rest.join('/')}`;
    if (byGlob.has(key)) return byGlob.get(key);
    const dir = {
      id: String(byId.size + 1), base, pattern: keyPattern(rest), deep: rest.length > 1 || rest.includes('**'),
      subs: [], nameSubs: [], names: null, versions: new Map(), watcher: null,
    };
    byGlob.set(key, dir);
    byId.set(dir.id, dir);
    return dir;
  }

  // The keys on disk now, sorted.
  const list = (dir) => {
    const found = [];
    const walk = (abs, rel, depth) => {
      let entries;
      try { entries = readdirSync(abs, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        const key = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) { if (dir.deep) walk(join(abs, e.name), key, depth + 1); }
        else if (e.isFile() && dir.pattern.test(key)) found.push(key);
      }
    };
    walk(dir.base, '', 0);
    return found.sort();
  };
  const entry = (dir, key) => files.at(join(dir.base, ...key.split('/')));
  const pathOf = (dir) => dir.base.split(sep).join('/');

  // What changed since last looked: the listing, to its watchers; each entry whose content
  // did (`only`, when the change names one), to the Dir's.
  const changed = (dir, only) => {
    const names = list(dir);
    const sameNames = dir.names !== null && names.length === dir.names.length && names.every((n, i) => n === dir.names[i]);
    // A change naming a folder (made, or removed with what's in it) can touch any key.
    const keys = only !== undefined && fits(dir, only) ? [only] : [...new Set([...dir.versions.keys(), ...names])];
    dir.names = names;
    if (!sameNames) for (const s of dir.nameSubs) push(s, [names.map(wireText)], [TEXTS]);
    for (const key of keys) {
      if (!fits(dir, key)) continue;
      const { text, version } = files.current(entry(dir, key));
      if (dir.versions.get(key) === version || (version === null && !dir.versions.has(key))) continue;
      if (version === null) dir.versions.delete(key); else dir.versions.set(key, version);
      for (const s of dir.subs) push(s, [wireText(key), wireText(text)], ['Text', text === null ? 'null' : 'Text']);
    }
  };
  const watchDisk = (dir) => {
    if (dir.watcher) return;
    mkdirSync(dir.base, { recursive: true });
    for (const key of list(dir)) dir.versions.set(key, files.current(entry(dir, key)).version);
    dir.names = list(dir);
    dir.watcher = watch(dir.base, { recursive: dir.deep }, (_event, name) => {
      changed(dir, name == null ? undefined : String(name).split(sep).join('/'));
    });
    dir.watcher.unref?.();
    // A watch can miss a change made in its first moments (FSEvents starts late on macOS), so
    // the folder is looked at once more just after.
    dir.recheck = setTimeout(() => changed(dir), RECHECK_MS);
    dir.recheck.unref?.();
  };

  // A message to `Dir` (rest: []), to a representative (`Dir:<id>`, `Dir:<id>:names`), or to
  // an entry (`Dir:<id>:[key]`, `Dir:<id>:[key]:read`).
  function receive(msg, fromFile, rest) {
    const op = opName(msg);
    if (rest.length === 0) {
      if (op !== '$new') return fail(msg, 'unhandled');
      const [[glob]] = msg.op;
      if (typeof glob !== 'string' || !/^(\.\.?\/|\/)/.test(glob)) return fail(msg, 'path');
      const segments = glob.split('/');
      const first = segments.findIndex(s => WILD.test(s));
      if (first === -1 || segments.slice(first).some(s => s === '' || s === '.' || s === '..')) return fail(msg, 'path');
      // A glob under the file system's root (`/*.md`) has `/` for its base.
      const lead = segments.slice(0, first).join('/') || (glob.startsWith('/') ? '/' : '.');
      const base = resolve(dirname(fromFile), lead);
      const dir = representative(base, segments.slice(first));
      return reply(msg, [`#<Dir:${dir.id}>`, { path: pathOf(dir) }], ['Dir', { path: 'Text' }]);
    }
    const dir = byId.get(String(rest[0]));
    if (!dir) return fail(msg, 'unhandled');
    const [, member, sub] = rest;
    if (typeof member === 'string' && member.startsWith('[') && member.endsWith(']')) {
      const key = member.slice(1, -1);
      if (!fits(dir, key)) return fail(msg, 'key');
      return files.receiveAt(entry(dir, key), msg, fromFile, sub);
    }
    if (member === 'names' && sub === undefined && op === '$unsub') return files.unsub(dir.nameSubs, msg);
    if (member === 'names' && sub === undefined && (op === '$sub' || op === '$sub.')) {
      watchDisk(dir);
      dir.nameSubs.push({ id: msg.id, to: msg.fr, at: msg.to });
      return op === '$sub.' ? undefined : reply(msg, [dir.names.map(wireText)], [TEXTS]);
    }
    if (member !== undefined) return fail(msg, 'unhandled');
    switch (op) {
      case 'names': return reply(msg, [list(dir).map(wireText)], [TEXTS]);
      case 'path': return reply(msg, [wireText(pathOf(dir))], ['Text']);
      // Each change to an entry, as it comes: nothing now.
      case '$sub.': watchDisk(dir); dir.subs.push({ id: msg.id, to: msg.fr, at: msg.to }); return undefined;
      case '$unsub': return files.unsub(dir.subs, msg);
      default: return fail(msg, 'unhandled');
    }
  }

  // A change made through the host reaches the Dir at once, not on the file system's time.
  files.onChange((abs) => {
    for (const dir of byId.values()) {
      if (!dir.watcher) continue;
      const rel = relative(dir.base, abs);
      if (rel.startsWith('..') || rel.startsWith(sep)) continue;
      const key = rel.split(sep).join('/');
      if (fits(dir, key)) changed(dir, key);
    }
  });

  return { receive, close: () => { for (const dir of byId.values()) { clearTimeout(dir.recheck); dir.watcher?.close(); } } };
}
