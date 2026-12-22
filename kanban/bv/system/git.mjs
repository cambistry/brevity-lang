// Git, as an plover actor (plover/host.mjs): commands run one at a time, in the order they
// arrive, so two never overlap on one repository.
//
//   use Git = "/system/git"
//   :code, :out, :err = Git.run!(dir: "../..", args: ["status", "--porcelain"])
//
// It replies the command's exit code and its output, raw. A relative `dir` is read from the
// file that asks. Git never prompts (GIT_TERMINAL_PROMPT=0): a command that would wait for
// credentials fails.
import { execFile } from 'child_process';
import { dirname, resolve } from 'path';

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/plover-text-and-addresses-2026-11-27.md):
// what this actor is sent is read plain, and what it replies goes out escaped. A List arrives as its
// cells (head, tail), which are walked as any object is.
const walk = (f) => function go(v) {
  if (typeof v === 'string') return f(v);
  if (Array.isArray(v)) return v.map(go);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)]));
  return v;
};
const plain = walk((t) => t.replace(/\\(\\|#<)/g, '$1'));
const wire = walk((t) => t.replace(/\\/g, '\\\\').replace(/#</g, '\\#<'));

export const document = {
  public: {
    'run!': [{ args: [{ dir: 'Text', args: ['%t', 'List', ['Text']] }], re: [{ code: 'Integer', out: 'Text', err: 'Text' }], writes: true }],
  },
};

// A List as it arrives: its cells (head, tail), not an array.
const itemsOf = (l) => {
  if (Array.isArray(l)) return l;
  const out = [];
  // It ends in the empty List, an empty array (a cell's tail may also be null).
  for (let c = l; c != null && !Array.isArray(c); c = c.tail) out.push(c.head);
  return out;
};
// A List as its message holds it, read by its tag (\`t\`): its items. Its tag is its elements' types
// by position, so a List of one is that element (notes/plover-list-tags-2026-12-10.md).
const listOf = (v, t) => (Array.isArray(t) && t.length === 3 && (typeof t[2] === 'string' || (Array.isArray(t[2]) && typeof t[2][0] === 'string' && t[2][0].startsWith('%'))) ? [v] : itemsOf(v));

const run = (dir, args) => new Promise((done) => {
  execFile('git', args, { cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, out, errOut) => {
    // A command that couldn't run at all (no git, no folder) has no exit code of its own.
    const code = err ? (typeof err.code === 'number' ? err.code : 127) : 0;
    done({ code, out: String(out ?? ''), err: String(errOut ?? '') || (code === 127 ? err.message : '') });
  });
});

// A call on the wire (notes/plover-op-call-object-2026-12-15.md): the bare name, or a one-key object,
// its value the args collapsed as a reply is; its args here a list, one value when its tag is lone.
const lone = (t) => typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%'));
const call = (msg) => {
  if (msg.op === null || typeof msg.op !== 'object') return [[], msg.op];
  const [op] = Object.keys(msg.op);
  const a = msg.op[op];
  return [Array.isArray(a) && !lone(msg.ty) ? a : [a], op];
};

function create(binding) {
  let queue = Promise.resolve();
  return {
    receive(msg) {
      const [raw, op] = call(msg);
      const args = plain(raw);
      if (op !== 'run!' || msg.to !== undefined) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.fr });
        return;
      }
      const [{ dir, args: list }] = args;
      const at = resolve(typeof msg.fr === 'string' && msg.fr.startsWith('/') ? dirname(msg.fr) : process.cwd(), dir);
      queue = queue.then(async () => {
        const r = await run(at, listOf(list, msg.ty?.args));
        binding.post({ id: msg.id, re: wire({ code: BigInt(r.code), out: r.out, err: r.err }), ty: { code: 'Integer', out: 'Text', err: 'Text' }, to: msg.fr });
      });
    },
  };
}

export default { document, create };
