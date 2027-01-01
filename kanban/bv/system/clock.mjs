// A clock, as an wire actor (wire/host.mjs): ticks, answered as a subscription.
//
//   use Clock = "/system/clock"
//   sub... Clock.every(seconds: 15), (now Text) { … }                    // after 15 s, and every 15 s
//   sub... Clock.every(seconds: 15, immediate: true), (now Text) { … }   // and at once
//
// Each tick replies on the subscription's id with the time, ISO-8601. A clock has no value
// now, so it answers `$sub.` and a `$sub` to it fails. The first tick comes after the
// interval, as JS's setInterval's does, unless `immediate` asks for one at once. Its timers
// come through the binding, so a test ticks it by hand.

// A Text on the wire is escaped, `\` as `\\` and `#<` as `\#<` (notes/wire-text-and-addresses-2026-11-27.md):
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
    every: ['=f', { args: { seconds: 'Integer', immediate: ['=opt', 'Boolean'] }, re: 'Text', writes: false }],
  },
};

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
  const { timers } = binding;
  const tick = (sub) => binding.post({ id: sub.id, re: wire(new Date(timers.now()).toISOString()), ty: 'Text', to: sub.to });
  const subs = [];
  return {
    // The host closing: every interval cleared, so nothing ticks after it.
    close() {
      for (const sub of subs.splice(0)) timers.clearInterval(sub.timer);
    },
    receive(msg) {
      const [args, op] = call(msg);
      // `$unsub` ends the subscription it names by its id and its sender, and carries
      // nothing else: its interval is cleared and nothing is said back.
      if (msg.to === ':every' && op === '$unsub') {
        const at = typeof msg.op !== 'string' || 'ty' in msg ? -1 : subs.findIndex((s) => s.id === msg.id && s.to === msg.fr);
        if (at < 0) { binding.post({ id: msg.id, ex: { $unsub: 'unhandled' }, to: msg.fr }); return; }
        timers.clearInterval(subs[at].timer);
        subs.splice(at, 1);
        return;
      }
      if (msg.to !== ':every' || op !== '$sub.') {
        if (msg.id !== undefined) binding.post({ id: msg.id, ex: { [op]: 'unhandled' }, to: msg.fr });
        return;
      }
      const [{ seconds, immediate = false } = {}] = args;
      const sub = { id: msg.id, to: msg.fr };
      sub.timer = timers.setInterval(() => tick(sub), Number(seconds) * 1000);
      subs.push(sub);
      if (immediate) tick(sub);
    },
  };
}

export default { document, create };
