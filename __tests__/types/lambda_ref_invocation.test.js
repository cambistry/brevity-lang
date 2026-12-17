import { compileActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════
// Runtime invocation of a locally-constructed lambda held in a callback slot.
//
// Companion to lambda_param_inference.test.js, which proves a lambda filling a
// callback slot infers its parameter type (and implicitly imports it, scoped).
// Here we prove the lowered lambda actually RUNS through Plover:
//
//   - assigned to a service-hosted type's callback field, then invoked locally;
//   - passed to a service method as a callback, where the remote holds a
//     fully-qualified reference back to it and invokes it through Plover.
//
// A lambda in a routed position is lowered to a synthesized dispatch handler
// `@N` under the function it's written in, and encoded as a local-form self-address
// `#<:fn:@N>` — the same convention the DOM closure-prop path uses. The host's
// perspective translation promotes `#<:fn:@N>` to `#<selfAddr:fn:@N>` as the carrying
// message leaves the actor, so a
// holder on another actor gets a reference it can route back through. The base
// runner doesn't relay in-process, so these tests model that promotion
// explicitly when invoking the reference back.
//
// Fully fictional service (`Widget`) and types (`Signal`, `Panel`) — no DOM,
// no browser. The Signal's `dismiss` is a silent endpoint reference; invoking
// `s.dismiss...` inside the lambda fires to whatever address the value carries,
// which is how each test observes that the lambda ran against a correctly
// reconstructed, reference-bearing value. (Silent members carry the silent `.`
// in their names — `onpress.`, `dismiss.` — and are launched with `...`.)
// ═══════════════════════════════════════════════════════════════════════════

const WIDGET_FIELD = {
  types: {
    ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }],
    ':Panel': [{ 'onpress.': ['%f', { args: [{ s: ':Signal' }], writes: true }], label: 'Text' }],
  },
};

const WIDGET_METHOD = {
  public: {
    'watch.': [{ args: [{ on: ['%f', { args: [{ s: ':Signal' }], writes: true }] }], writes: true }],
  },
  types: { ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }] },
};

// A Signal value as it arrives on the wire: its silent `dismiss` reference
// holds an address, its `code` a datum. Its fields are named only, so it travels
// as their object, its tag saying it's a Signal.
const sigWire = { dismiss: '#<caller:d>', code: 7 };
const sigTag = 'Widget:Signal';

// ── Carrier 1: a service-hosted type's callback field ────────────────────────
// Construct `Panel` (imported from Widget) with a lambda for its `onpress`
// callback field, then invoke that field locally. The lambda's body fires the
// Signal's silent `dismiss` reference, which must reach the carried address.

describe('lambda ref invocation — service-hosted type callback field', () => {
  const fixture = String.raw`
    use :Panel = "Widget"
    \ Generic lambda: param type inferred as Widget::Signal from the field.
    @generic. = (sig: Widget::Signal) -> {
      p = Panel(onpress.: (s) -> { s.dismiss... }, label: "a")
      p.onpress(sig)...
    }
    \ Typed lambda: param explicitly qualified, matching the slot.
    @typed. = (sig: Widget::Signal) -> {
      p = Panel(onpress.: (s Widget::Signal) -> { s.dismiss... }, label: "b")
      p.onpress(sig)...
    }
  `;
  const remotes = [{ path: 'Widget', service: WIDGET_FIELD }];

  it('invokes a generic lambda assigned to the field (fires to the carried address)', async () => {
    const actor = await (await compileActor(fixture, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'generic.': { sig: sigWire } }, 'ty': { sig: sigTag }, fr: 'caller' } },
      { output: { id: expect.any(String), op: 'd', to: 'caller:d', fr: ':generic.:@0' } },
    );
  });

  it('invokes a correctly-typed lambda assigned to the field', async () => {
    const actor = await (await compileActor(fixture, { compileOptions: { remotes } })).spawn();
    await expectActorBehavior(actor,
      { input: { id: '2', op: { 'typed.': { sig: sigWire } }, 'ty': { sig: sigTag }, fr: 'caller' } },
      { output: { id: expect.any(String), op: 'd', to: 'caller:d', fr: ':typed.:@0' } },
    );
  });
});

// ── Carrier 2: a service method callback parameter, invoked through Plover ───────
// Pass a lambda to `Widget.watch`. The outgoing call must carry a routable
// self-reference to the lambda (`#<:go.:@N>`), not a bare label. Then — modelling
// the host promoting it to `#<selfAddr:go.:@N>` and the remote invoking it — a Plover
// message routed to that reference runs the lambda.

describe('lambda ref invocation — service method callback param (Plover round-trip)', () => {
  const fixture = `
    use Widget
    @go. = { Widget.watch(on: (s) -> { s.dismiss... })... }
  `;
  const remotes = [{ path: 'Widget', service: WIDGET_METHOD }];

  it('hands the remote a routable self-reference to the lambda', async () => {
    const actor = await (await compileActor(fixture, { compileOptions: { remotes } })).spawn();
    await actor.sendAsync({ id: '1', op: 'go.', fr: 'caller' });
    const watch = actor.posts.find(p => p.op !== null && typeof p.op === 'object' && 'watch.' in p.op);
    expect(watch).toBeTruthy();
    expect(watch.to).toBe('Widget');
    // The callback arg is the lambda's relative self-address, under `go.`: a
    // reference the host promotes to #<selfAddr:go.:@0> so the remote can route back.
    expect(watch.op['watch.'].on).toBe('#<:go.:@0>');
  });

  it('runs the lambda when the remote invokes the reference through Plover', async () => {
    const actor = await (await compileActor(fixture, { compileOptions: { remotes } })).spawn();
    await actor.sendAsync({ id: '1', op: 'go.', fr: 'caller' });
    const watch = actor.posts.find(p => p.op !== null && typeof p.op === 'object' && 'watch.' in p.op);
    expect(watch.op['watch.'].on).toBe('#<:go.:@0>');

    const before = actor.posts.length;
    // The host promoted our reference to a fully-qualified address; the remote
    // invokes the callback through Plover by sending to it (positional arg, as a
    // callback invocation is lowered), and the host delivers it to us relative
    // to us. The value arrives as a wire Signal.
    await actor.sendAsync({
      id: '2',
      op: { '@0': sigWire },
      'ty': sigTag,
      to: ':go.:@0',
      fr: 'Widget',
    });
    const fired = actor.posts.slice(before);
    expect(fired).toContainEqual(
      expect.objectContaining({ op: 'd', to: 'caller:d' }),
    );
  });
});
