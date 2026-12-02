import { expectBehavior, expectActorBehavior, createActor } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Closure-subscribe coverage without HTML dependency.
//
// `closure_address.test.js` proves the bare-closure primitive (single-ref
// capture, numeric address @N, replay under same subscription id). This file
// fills the remaining cross-target surface that the browser/HTML integration
// tests exercise only on the browser target:
//
//   1. Multi-ref capture — `f = { a + b }` must replay when EITHER dep mutates.
//   2. Payload-carried closure address — a handler that returns `"#<:@N>"` as
//      a plain string; the receiver extracts the address and posts subscribe.
//      This is the protocol that HTML uses to bind text nodes to closures,
//      generalized to any actor.
//   3. Inter-actor — two separately compiled actors, the test driver shepherds
//      messages between them, mirroring the pattern in
//      `subscribe.test.js` §4 (Section 4 — interop fn) but targeting a bare
//      closure rather than a named public fn.
//
// Targets: JS is the reference. Erlang and Rust are expected to cover the
// single-ref primitive; multi-ref and payload-address paths may surface gaps
// on either or both — those failures are intentional, to catch parity drift
// (per the per-target-test-skipping prohibition, we do not gate by target).
// ═══════════════════════════════════════════════════════════════════════════════


// One script for the file. Its closures are addressed in declaration order:
// `f` is @0, `sum` @1, `g` @2, `fm` @3. Section 3 runs two or three actors of it,
// one the publisher, the others subscribers.
const script = `
  a *Text = "hello"
  b *Text = "world"
  f = { a + " " + b }

  ia *Integer = 2
  ib *Integer = 3
  sum = { ia + ib }

  content *Text = "initial"
  g = { content }

  meta *Text = "m-init"
  fm = { meta }

  received *Text = ""

  @setA. = (v: Text) -> { a <- v }
  @setB. = (v: Text) -> { b <- v }
  @setIA. = (v: Integer) -> { ia <- v }
  @setIB. = (v: Integer) -> { ib <- v }

  @getAddr = () -> ref: &g
  @getMetaAddr = () -> ref: &fm
  @bump. = (v: Text) -> { content <- v }
  @bumpMeta. = (v: Text) -> { meta <- v }

  @routedRe. = (v: Text) -> { received <- v }
  @readReceived = () -> :received as Text
`;


// ─── Section 1 ─────────────────────────────────────────────────────────────────
// Multi-ref capture — a single closure reads more than one `*` ref. Mutation
// of either ref must replay the closure to all subscribers under the original
// subscription id, with the re payload being the re-evaluated composite.
// ───────────────────────────────────────────────────────────────────────────────

describe('closure-subscribe — multi-ref capture', () => {
  it('initial re reflects composite of both captured refs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@0', from: 'c' } },
      { output: { id: '1', re: ['hello world'], ty: ['Text'], to: 'c', from: ':@0' } },
    );
  });

  it('mutation of first captured ref replays composite', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@0', from: 'c' } },
      { output: { id: '1', re: ['hello world'], ty: ['Text'], to: 'c', from: ':@0' } },
      { input: { id: '2', op: [[{ v: 'hi' }], 'setA.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: ['hi world'], ty: ['Text'], to: 'c', from: ':@0' } },
    );
  });

  it('mutation of second captured ref replays composite', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@0', from: 'c' } },
      { output: { id: '1', re: ['hello world'], ty: ['Text'], to: 'c', from: ':@0' } },
      { input: { id: '2', op: [[{ v: 'earth' }], 'setB.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: ['hello earth'], ty: ['Text'], to: 'c', from: ':@0' } },
    );
  });

  it('successive mutations of different refs each produce their own replay', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@0', from: 'c' } },
      { output: { id: '1', re: ['hello world'], ty: ['Text'], to: 'c', from: ':@0' } },
      { input: { id: '2', op: [[{ v: 'hi' }], 'setA.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: ['hi world'], ty: ['Text'], to: 'c', from: ':@0' } },
      { input: { id: '3', op: [[{ v: 'there' }], 'setB.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: ['hi there'], ty: ['Text'], to: 'c', from: ':@0' } },
    );
  });

  // Integer-valued composite — proves the mechanism isn't specific to Text
  // concatenation. Wire shape uses BigInt per the Integer type contract.
  it('Integer composite replays on either dep mutation', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@1', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c', from: ':@1' } },
      { input: { id: '2', op: [[{ v: 10 }], 'setIA.'], 'ty': [[{ v: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [13], ty: ['Integer'], to: 'c', from: ':@1' } },
      { input: { id: '3', op: [[{ v: 100 }], 'setIB.'], 'ty': [[{ v: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [110], ty: ['Integer'], to: 'c', from: ':@1' } },
    );
  });
});


// ─── Section 2 ─────────────────────────────────────────────────────────────────
// Payload-carried closure address — a handler returns a closure's address as a
// value (`&g`, `#<:@2>`) rather than via template interpolation. The caller
// takes the address's selector and posts a subscribe to it.
//
// This is the wire-level generalization of the Phase 2→4 HTML flow: any actor
// can hand out a closure address in a reply or payload field, and any receiver
// can subscribe to it by parsing the delimiter. No template or HTML required.
// ───────────────────────────────────────────────────────────────────────────────

describe('closure-subscribe — payload-carried address', () => {
  it('handler reply carries closure address; subscribing to it yields initial re', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: 'getAddr', from: 'c' } },
      { output: expect.objectContaining({ id: 'A', re: [{ ref: '#<:@2>' }], to: 'c' }) },
      { input: { id: 'S', op: '$sub', to: ':@2', from: 'c' } },
      { output: { id: 'S', re: ['initial'], ty: ['Text'], to: 'c', from: ':@2' } },
    );
  });

  it('subsequent set on captured ref replays to the subscriber', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: 'getAddr', from: 'c' } },
      { output: expect.objectContaining({ id: 'A', re: [{ ref: '#<:@2>' }], to: 'c' }) },
      { input: { id: 'S', op: '$sub', to: ':@2', from: 'c' } },
      { output: { id: 'S', re: ['initial'], ty: ['Text'], to: 'c', from: ':@2' } },
      { input: { id: 'B', op: [[{ v: 'updated' }], 'bump.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: 'S', re: ['updated'], ty: ['Text'], to: 'c', from: ':@2' } },
    );
  });

  // Multiple closures — publisher hands out two distinct addresses, subscriber
  // can choose which one to bind. Proves the returned address is the handle
  // that selects the binding, not just a uniform "subscribe to me" ping.
  // Mutating content replays to subA only: the next post after it is subB's
  // replay of the meta mutation.
  it('two address handles route to independent closures', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: 'getAddr', from: 'c' } },
      { output: expect.objectContaining({ id: 'A', re: [{ ref: '#<:@2>' }], to: 'c' }) },
      { input: { id: 'B', op: 'getMetaAddr', from: 'c' } },
      { output: expect.objectContaining({ id: 'B', re: [{ ref: '#<:@3>' }], to: 'c' }) },
      { input: { id: 'SA', op: '$sub', to: ':@2', from: 'subA' } },
      { output: { id: 'SA', re: ['initial'], ty: ['Text'], to: 'subA', from: ':@2' } },
      { input: { id: 'SB', op: '$sub', to: ':@3', from: 'subB' } },
      { output: { id: 'SB', re: ['m-init'], ty: ['Text'], to: 'subB', from: ':@3' } },
      { input: { id: 'M1', op: [[{ v: 'c-new' }], 'bump.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: 'SA', re: ['c-new'], ty: ['Text'], to: 'subA', from: ':@2' } },
      { input: { id: 'M2', op: [[{ v: 'm-new' }], 'bumpMeta.'], 'ty': [[{ v: 'Text' }]], from: 'c' } },
      { output: { id: 'SB', re: ['m-new'], ty: ['Text'], to: 'subB', from: ':@3' } },
    );
  });
});


// ─── Section 3 ─────────────────────────────────────────────────────────────────
// Inter-actor with manual shepherding — separately spawned actors, the test
// routes messages between them. Parallels `subscribe.test.js` §4 but for a bare
// closure on the publisher. Each re the publisher addresses to a subscriber is
// sent to it as a `@routedRe` call with the re value as :v, in place of the
// subscribe-side runtime logic (which doesn't exist at the user level for bare
// closures — it's what the HTML runtime provides in the browser target).
// ───────────────────────────────────────────────────────────────────────────────

describe('closure-subscribe — inter-actor shepherded', () => {
  it('subscriber records initial re forwarded from publisher', async () => {
    const pub = await createActor(script);
    const sub = await createActor(script);
    await expectActorBehavior(pub,
      { input: { id: 'S1', op: '$sub', to: ':@2', from: 'sub' } },
      { output: { id: 'S1', re: ['initial'], ty: ['Text'], to: 'sub', from: ':@2' } },
    );
    await expectActorBehavior(sub,
      { input: { id: 'r-S1', op: [[{ v: 'initial' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
      { input: { id: 'Q', op: 'readReceived', from: 'caller' } },
      { output: expect.objectContaining({ id: 'Q', re: [{ received: 'initial' }], to: 'caller' }) },
    );
  });

  it('subscriber records replay after publisher-side mutation', async () => {
    const pub = await createActor(script);
    const sub = await createActor(script);
    await expectActorBehavior(pub,
      { input: { id: 'S1', op: '$sub', to: ':@2', from: 'sub' } },
      { output: { id: 'S1', re: ['initial'], ty: ['Text'], to: 'sub', from: ':@2' } },
    );
    await expectActorBehavior(sub,
      { input: { id: 'r-S1', op: [[{ v: 'initial' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
    );
    await expectActorBehavior(pub,
      { input: { id: 'B1', op: [[{ v: 'first' }], 'bump.'], 'ty': [[{ v: 'Text' }]], from: 'caller' } },
      { output: { id: 'S1', re: ['first'], ty: ['Text'], to: 'sub', from: ':@2' } },
    );
    await expectActorBehavior(sub,
      { input: { id: 'r-S1', op: [[{ v: 'first' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
    );
    await expectActorBehavior(pub,
      { input: { id: 'B2', op: [[{ v: 'second' }], 'bump.'], 'ty': [[{ v: 'Text' }]], from: 'caller' } },
      { output: { id: 'S1', re: ['second'], ty: ['Text'], to: 'sub', from: ':@2' } },
    );
    await expectActorBehavior(sub,
      { input: { id: 'r-S1', op: [[{ v: 'second' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
      { input: { id: 'Q', op: 'readReceived', from: 'caller' } },
      { output: expect.objectContaining({ id: 'Q', re: [{ received: 'second' }], to: 'caller' }) },
    );
  });

  it('two subscribers on the same publisher @2 each get their own re stream', async () => {
    const pub = await createActor(script);
    const subA = await createActor(script);
    const subB = await createActor(script);
    // Two distinct subscribe ids from two distinct subscriber addresses.
    await expectActorBehavior(pub,
      { input: { id: 'SA', op: '$sub', to: ':@2', from: 'subA' } },
      { output: { id: 'SA', re: ['initial'], ty: ['Text'], to: 'subA', from: ':@2' } },
      { input: { id: 'SB', op: '$sub', to: ':@2', from: 'subB' } },
      { output: { id: 'SB', re: ['initial'], ty: ['Text'], to: 'subB', from: ':@2' } },
    );
    await expectActorBehavior(subA,
      { input: { id: 'r-SA', op: [[{ v: 'initial' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
    );
    await expectActorBehavior(subB,
      { input: { id: 'r-SB', op: [[{ v: 'initial' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
    );
    await expectActorBehavior(pub,
      { input: { id: 'B', op: [[{ v: 'broadcast' }], 'bump.'], 'ty': [[{ v: 'Text' }]], from: 'caller' } },
      { output: { id: 'SA', re: ['broadcast'], ty: ['Text'], to: 'subA', from: ':@2' } },
      { output: { id: 'SB', re: ['broadcast'], ty: ['Text'], to: 'subB', from: ':@2' } },
    );
    await expectActorBehavior(subA,
      { input: { id: 'r-SA', op: [[{ v: 'broadcast' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
      { input: { id: 'QA', op: 'readReceived', from: 'caller' } },
      { output: expect.objectContaining({ re: [{ received: 'broadcast' }] }) },
    );
    await expectActorBehavior(subB,
      { input: { id: 'r-SB', op: [[{ v: 'broadcast' }], 'routedRe.'], 'ty': [[{ v: 'Text' }]], from: 'router' } },
      { input: { id: 'QB', op: 'readReceived', from: 'caller' } },
      { output: expect.objectContaining({ re: [{ received: 'broadcast' }] }) },
    );
  });
});
