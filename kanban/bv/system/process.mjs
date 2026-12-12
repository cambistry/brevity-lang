// The process an app runs in, as an opre actor (opre/host.mjs): its environment, today's
// date, and its exit. It handles signals itself: SIGTERM and SIGHUP end the process, with
// the conventional codes, and none reaches the program.
//
//   use Process = "/system/process"
//   home = Process.env(name: "HOME", fallback: "")
//   Process.exit(code: 0)...
//   :code, :err = Process.run!(command: "pbcopy", input: title)   // its exit code (-1 if it can't run), and why it failed: "" when it didn't
//   as List[Text] = Process.args()            // the app's command-line arguments (opre run <app> …)
//   Process.write(text: t)...                 // to stdout
//   Process.error(text: t)...                 // to stderr
//   ok Boolean = Process.tty                  // whether stdin is a terminal

export const document = {
  public: {
    env: [{ args: [{ name: 'Text', fallback: 'Text' }], re: ['Text'], writes: false }],
    today: [{ re: ['Text'], writes: false }],
    'exit.': [{ args: [{ code: 'Integer' }], writes: true }],
    'run!': [{ args: [{ command: 'Text', input: 'Text' }], re: [{ code: 'Integer', err: 'Text' }], writes: true }],
    args: [{ re: [['%t', 'List', ['Text']]], writes: false }],
    'write.': [{ args: [{ text: 'Text' }], writes: true }],
    'error.': [{ args: [{ text: 'Text' }], writes: true }],
    tty: [{ re: ['Boolean'], writes: false }],
  },
};

const SIGNALS = { SIGTERM: 143, SIGHUP: 129 };

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/opre-text-and-addresses-2026-11-27.md):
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

// A List of Text as its message holds it: its value, and its tag, its elements' types by position.
// A List of one is that element.
const textsOf = (xs) => (xs.length === 1 ? [xs[0], ['%t', 'List', 'Text']] : [xs, ['%t', 'List', ...(xs.length ? [xs.map(() => 'Text')] : [])]]);

// The local date, `YYYY-MM-DD`.
const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function create(binding) {
  const proc = binding.process;
  for (const [signal, code] of Object.entries(SIGNALS)) proc.on(signal, () => proc.exit(code));
  const reply = (msg, re, ty) => binding.post({ id: msg.id, re: wire(re), ty, to: msg.from });
  const ops = {
    env: (msg, [{ name, fallback }]) => {
      const v = proc.env[name];
      reply(msg, v === undefined ? fallback : v, 'Text');
    },
    today: (msg) => reply(msg, today(), 'Text'),
    'exit.': (_msg, [{ code }]) => proc.exit(Number(code)),
    args: (msg) => reply(msg, ...textsOf([...(binding.args ?? [])])),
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
      const [raw, op] = Array.isArray(msg.op) ? msg.op : [[], msg.op];
      const args = plain(raw);
      const handler = ops[op];
      if (!handler) {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.from });
        return;
      }
      handler(msg, args);
    },
  };
}

export default { document, create };
