// Git, as an opre actor (opre/host.mjs): commands run one at a time, in the order they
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

export const document = {
  public: {
    'run!': [{ args: [{ dir: 'Text', args: [['Text'], { '%t': 'List' }] }], re: [{ code: 'Integer', out: 'Text', err: 'Text' }], writes: true }],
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

const run = (dir, args) => new Promise((done) => {
  execFile('git', args, { cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, out, errOut) => {
    // A command that couldn't run at all (no git, no folder) has no exit code of its own.
    const code = err ? (typeof err.code === 'number' ? err.code : 127) : 0;
    done({ code, out: String(out ?? ''), err: String(errOut ?? '') || (code === 127 ? err.message : '') });
  });
});

function create(binding) {
  let queue = Promise.resolve();
  return {
    receive(msg) {
      const [args, op] = Array.isArray(msg.op) ? msg.op : [[], msg.op];
      if (op !== 'run!' || msg.to !== undefined) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.from });
        return;
      }
      const [{ dir, args: list }] = args;
      const at = resolve(typeof msg.from === 'string' && msg.from.startsWith('/') ? dirname(msg.from) : process.cwd(), dir);
      queue = queue.then(async () => {
        const r = await run(at, itemsOf(list));
        binding.post({ id: msg.id, re: [{ code: BigInt(r.code), out: r.out, err: r.err }], ty: [{ code: 'Integer', out: 'Text', err: 'Text' }], to: msg.from });
      });
    },
  };
}

export default { document, create };
