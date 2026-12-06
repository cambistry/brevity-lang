// A clock, as an opre actor (opre/host.mjs): ticks, answered as a subscription.
//
//   use Clock = "/system/clock"
//   sub... Clock.every(seconds: 15), (now Text) { … }                    // after 15 s, and every 15 s
//   sub... Clock.every(seconds: 15, immediate: true), (now Text) { … }   // and at once
//
// Each tick replies on the subscription's id with the time, ISO-8601. A clock has no value
// now, so it answers `$sub.` and a `$sub` to it fails. The first tick comes after the
// interval, as JS's setInterval's does, unless `immediate` asks for one at once. Its timers
// come through the binding, so a test ticks it by hand.

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/opre-text-and-addresses-2026-11-27.md):
// what this actor replies goes out escaped.
const walk = (f) => function go(v) {
  if (typeof v === 'string') return f(v);
  if (Array.isArray(v)) return v.map(go);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)]));
  return v;
};
const wire = walk((t) => t.replace(/\\/g, '\\\\').replace(/#</g, '\\#<'));

export const document = {
  public: {
    every: [{ args: [{ seconds: 'Integer', immediate: ['%opt', 'Boolean'] }], re: ['Text'], writes: false }],
  },
};

function create(binding) {
  const { timers } = binding;
  const tick = (sub) => binding.post({ id: sub.id, re: wire([new Date(timers.now()).toISOString()]), ty: ['Text'], to: sub.to });
  const subs = [];
  return {
    receive(msg) {
      const [args, op] = Array.isArray(msg.op) ? msg.op : [[], msg.op];
      // `$unsub` ends the subscription it names by its id and its sender, and carries
      // nothing else: its interval is cleared and nothing is said back.
      if (msg.to === ':every' && op === '$unsub') {
        const at = Array.isArray(msg.op) || 'ty' in msg ? -1 : subs.findIndex((s) => s.id === msg.id && s.to === msg.from);
        if (at < 0) { binding.post({ id: msg.id, ex: { $unsub: 'unhandled' }, to: msg.from }); return; }
        timers.clearInterval(subs[at].timer);
        subs.splice(at, 1);
        return;
      }
      if (msg.to !== ':every' || op !== '$sub.') {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.from });
        return;
      }
      const [{ seconds, immediate = false } = {}] = args;
      const sub = { id: msg.id, to: msg.from };
      sub.timer = timers.setInterval(() => tick(sub), Number(seconds) * 1000);
      subs.push(sub);
      if (immediate) tick(sub);
    },
  };
}

export default { document, create };
