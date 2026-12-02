// A clock, as an opre actor (opre/host.mjs): ticks, answered as a subscription.
//
//   use Clock = "/system/clock"
//   sub Clock.every(seconds: 15), (now Text) { … }                    // after 15 s, and every 15 s
//   sub Clock.every(seconds: 15, immediate: true), (now Text) { … }   // and at once
//
// Each tick replies on the subscription's id with the time, ISO-8601. The first comes after
// the interval, as JS's setInterval's does, unless `immediate` asks for one at once. Its
// timers come through the binding, so a test ticks it by hand.

export const document = {
  public: {
    every: [{ args: [{ seconds: 'Integer', immediate: { '%opt': 'Boolean' } }], re: ['Text'], writes: false }],
  },
};

function create(binding) {
  const { timers } = binding;
  const tick = (sub) => binding.post({ id: sub.id, re: [new Date(timers.now()).toISOString()], ty: ['Text'], to: sub.to });
  return {
    receive(msg) {
      const [args, op] = Array.isArray(msg.op) ? msg.op : [[], msg.op];
      if (msg.to !== ':every' || op !== '$sub') {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.from });
        return;
      }
      const [{ seconds, immediate = false } = {}] = args;
      const sub = { id: msg.id, to: msg.from };
      timers.setInterval(() => tick(sub), Number(seconds) * 1000);
      if (immediate) tick(sub);
    },
  };
}

export default { document, create };
