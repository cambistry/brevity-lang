// The process an app runs in, as an wire actor (wire/host.mjs): its environment, today's
// date, and its exit. It handles signals itself: SIGTERM and SIGHUP end the process, with
// the conventional codes, and none reaches the program.
//
//   use Process = "/system/process"
//   home = Process.env(name: "HOME", fallback: "")
//   Process.exit(code: 0)...
//   :code, :err = Process.run!(command: "pbcopy", input: title)   // its exit code (-1 if it can't run), and why it failed: "" when it didn't
//   Process.write(text: t)...                 // to stdout
//   Process.error(text: t)...                 // to stderr
//   ok Boolean = Process.tty                  // whether stdin is a terminal

export const document = {
  public: {
    env: ['=f', { args: { name: 'Text', fallback: 'Text' }, re: 'Text', writes: false }],
    today: ['=f', { re: 'Text', writes: false }],
    'exit.': ['=f', { args: { code: 'Integer' }, writes: true }],
    'run!': ['=f', { args: { command: 'Text', input: 'Text' }, re: { code: 'Integer', err: 'Text' }, writes: true }],
    'write.': ['=f', { args: { text: 'Text' }, writes: true }],
    'error.': ['=f', { args: { text: 'Text' }, writes: true }],
    tty: ['=f', { re: 'Boolean', writes: false }],
  },
};

const SIGNALS = { SIGTERM: 143, SIGHUP: 129 };

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/wire-text-and-addresses-2026-11-27.md):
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

// The local date, `YYYY-MM-DD`.
const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// A call on the wire (notes/wire-op-call-object-2026-12-15.md): the bare name, or a one-key object,
// its value the args collapsed as a reply is; its args here a list, one value when its tag is lone.
const lone = (t) => typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('='));
const call = (msg) => {
  if (msg.op === null || typeof msg.op !== 'object') return [[], msg.op];
  const [op] = Object.keys(msg.op);
  const a = msg.op[op];
  return [Array.isArray(a) && !lone(msg.ty) ? a : [a], op];
};

function create(binding) {
  const proc = binding.process;
  for (const [signal, code] of Object.entries(SIGNALS)) proc.on(signal, () => proc.exit(code));
  const reply = (msg, re, ty) => binding.post({ id: msg.id, re: wire(re), ty, to: msg.fr });
  const ops = {
    env: (msg, [{ name, fallback }]) => {
      const v = proc.env[name];
      reply(msg, v === undefined ? fallback : v, 'Text');
    },
    today: (msg) => reply(msg, today(), 'Text'),
    'exit.': (_msg, [{ code }]) => proc.exit(Number(code)),
    'write.': (_msg, [{ text }]) => { proc.stdout.write(text); },
    'error.': (_msg, [{ text }]) => { proc.stderr?.write(text); },
    tty: (msg) => reply(msg, proc.stdin?.isTTY === true, 'Boolean'),
    // A command run through the shell, the input on its stdin: its exit code, and why it
    // failed (the spawn's error, else what it said on stderr), "" when it didn't.
    'run!': (msg, [{ command, input }]) => {
      const r = binding.spawn(command, { input, shell: true, encoding: 'utf8' });
      const code = r.status ?? -1;
      const err = code === 0 ? '' : (r.error?.message ?? String(r.stderr ?? '').trim());
      reply(msg, { code: BigInt(code), err }, { code: 'Integer', err: 'Text' });
    },
  };
  return {
    receive(msg) {
      const [raw, op] = call(msg);
      const args = plain(raw);
      const handler = ops[op];
      if (!handler) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.fr });
        return;
      }
      handler(msg, args);
    },
  };
}

export default { document, create };
