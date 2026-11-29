// The process an app runs in, as an opre actor (opre/host.mjs): its environment, today's
// date, and its exit. It handles signals itself: SIGTERM and SIGHUP end the process, with
// the conventional codes, and none reaches the program.
//
//   use Process = "./process"
//   home = Process.env(name: "HOME", fallback: "")
//   Process.exit(code: 0)...

export const document = {
  public: {
    env: [{ args: [{ name: 'Text', fallback: 'Text' }], re: ['Text'], writes: false }],
    today: [{ re: ['Text'], writes: false }],
    'exit.': [{ args: [{ code: 'Integer' }], writes: true }],
  },
};

const SIGNALS = { SIGTERM: 143, SIGHUP: 129 };

// The local date, `YYYY-MM-DD`.
const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function create(binding) {
  const proc = binding.process;
  for (const [signal, code] of Object.entries(SIGNALS)) proc.on(signal, () => proc.exit(code));
  const reply = (msg, re, ty) => binding.post({ id: msg.id, re, ty, to: msg.from });
  const ops = {
    env: (msg, [{ name, fallback }]) => {
      const v = proc.env[name];
      reply(msg, [v === undefined ? fallback : v], ['Text']);
    },
    today: (msg) => reply(msg, [today()], ['Text']),
    'exit.': (_msg, [{ code }]) => proc.exit(Number(code)),
  };
  return {
    receive(msg) {
      const [args, op] = Array.isArray(msg.op) ? msg.op : [[], msg.op];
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
