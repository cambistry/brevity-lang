import { expectBehavior, expectActorBehavior, createActor, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `$sub` to a cell — long-lived correlation. Initial `re` is the current value;
// every later `$set` of the cell replays a new `re` to each registered subscriber
// using the stored id.
//
// Single combined script keeps the compiled artifact consistent across test
// suites (the Erlang target writes to a shared per-worker dir, so each unique
// source overwrites the prior compile).
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  @val *Integer = 0
  @label *Text = "hi"
  @flag *Boolean = false
`;

// The subscribing side: a local child, a remote alias stubbed by the test, and
// \`pub\`, an actor of \`script\` that the interop test routes to by hand.
const subscriber = `
  use Remote = "Remote" as { val *Integer }
  use pub = "pub" as { val *Integer }

  C = () -> *{ @val *Integer = 0 }

  c = C()
  last *Integer = 0
  a *Integer = 0
  b *Integer = 0
  pings *Integer = 0
  viaRef *Integer = 0

  keep. = (v Integer) -> { viaRef <- v }

  @doSubscribe. = { sub c.val, (v) -> { last <- v } }
  @setVal. = (n: Integer) -> { c.val <- n }

  @delimited. = { sub(c.val, (v) -> { a <- v }) }
  @trailing. = { sub(c.val) (v) -> { b <- v } }
  @headerless. = { sub c.val, () -> { pings <- pings + 1 } }
  @byReference. = { sub c.val, &keep. }

  @subRemote. = { sub Remote.val, (v) -> { last <- v } }

  @subPub. = { sub pub.val, (v) -> { last <- v } }
  @setPub. = (n: Integer) -> { pub.val <- n }
`;

describe('subscribe — initial value', () => {
  it('integer cell: first re carries current value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'c', fr: ':val' } },
    );
  });

  it('text cell: first re carries current text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':label', fr: 'c' } },
      { output: { id: '1', 'ty': 'Text', re: 'hi', to: 'c', fr: ':label' } },
    );
  });

  it('boolean cell: first re carries current flag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':flag', fr: 'c' } },
      { output: { id: '1', 'ty': 'Boolean', re: false, to: 'c', fr: ':flag' } },
    );
  });
});

describe('subscribe — replay on set', () => {
  it('set after subscribe replays new value with same id', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '9', 'ty': 'Integer', re: 0, to: 'c', fr: ':val' } },
      { input: { op: { '$set.': 7 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: '9', 'ty': 'Integer', re: 7, to: 'c', fr: ':val' } },
    );
  });

  it('multiple sets each replay', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'c', fr: ':val' } },
      { input: { op: { '$set.': 10 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 10, to: 'c', fr: ':val' } },
      { input: { op: { '$set.': 20 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 20, to: 'c', fr: ':val' } },
      { input: { op: { '$set.': 30 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 30, to: 'c', fr: ':val' } },
    );
  });

  it('text cell replays on set', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: '$sub', to: ':label', fr: 'c' } },
      { output: { id: '5', 'ty': 'Text', re: 'hi', to: 'c', fr: ':label' } },
      { input: { op: { '$set.': 'bye' }, to: ':label', 'ty': 'Text', fr: 'c' } },
      { output: { id: '5', 'ty': 'Text', re: 'bye', to: 'c', fr: ':label' } },
    );
  });
});

describe('subscribe — multiple subscribers', () => {
  it('two subscribers each receive replays under their own ids', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: '$sub', to: ':val', fr: 'a' } },
      { output: { id: 'A', 'ty': 'Integer', re: 0, to: 'a', fr: ':val' } },
      { input: { id: 'B', op: '$sub', to: ':val', fr: 'b' } },
      { output: { id: 'B', 'ty': 'Integer', re: 0, to: 'b', fr: ':val' } },
      { input: { op: { '$set.': 42 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: 'A', 'ty': 'Integer', re: 42, to: 'a', fr: ':val' } },
      { output: { id: 'B', 'ty': 'Integer', re: 42, to: 'b', fr: ':val' } },
    );
  });
});

describe('subscribe — independence from get', () => {
  it('subscribe does not interfere with normal get/set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'c', fr: ':val' } },
      { input: { op: { '$set.': 5 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 5, to: 'c', fr: ':val' } },
      { input: { id: '2', op: 'val', fr: 'c' } },
      { output: { id: '2', 'ty': 'Integer', re: 5, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Call-site syntax — `sub <child>.<field>, (v) -> { body }`
//
// Covers the Brevity source-level subscribe expression against a locally-
// defined actor. The caller posts `$sub` to the child's field, registers
// a persistent handler on its own side, and each incoming `re` dispatches to
// the handler body with `v` bound to the new value.
// ═══════════════════════════════════════════════════════════════════════════════

describe('subscribe — call-site syntax', () => {
  // Module-level `c = C()` keeps the child actor alive across calls. Tests
  // drive the actor with external messages (subscribe, set, test.get) so the
  // event loop processes pending notifications between invocations.

  it('handler captures initial value after subscribe', async () => {
    await expectBehavior(subscriber,
      { input: { id: '1', op: 'doSubscribe.', fr: 'caller' } },
      { input: { id: '2', test: { get: '~last' }, fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 0, to: 't' } },
    );
  });

  it('handler re-runs when the subscribed cell is set', async () => {
    await expectBehavior(subscriber,
      { input: { id: '1', op: 'doSubscribe.', fr: 'caller' } },
      { input: { id: '2', op: { 'setVal.': { n: 42 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { input: { id: '3', test: { get: '~last' }, fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 42, to: 't' } },
    );
  });

  it('handler captures the latest value across multiple sets', async () => {
    await expectBehavior(subscriber,
      { input: { id: '1', op: 'doSubscribe.', fr: 'caller' } },
      { input: { id: '2', op: { 'setVal.': { n: 5 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { input: { id: '3', op: { 'setVal.': { n: 10 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { input: { id: '4', op: { 'setVal.': { n: 99 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { input: { id: '5', test: { get: '~last' }, fr: 't' } },
      { output: { id: '5', ty: 'Integer', re: 99, to: 't' } },
    );
  });
});

// `sub` takes the forms `over` takes, with a function or a reference to one as its
// handler. The handler's header takes any subset of the delivered value, none
// included: a ping that something changed.
describe('sub — its forms', () => {
  it('each form subscribes, and each handler runs on the first delivery and each write', async () => {
    await expectBehavior(subscriber,
      { input: { id: '1', op: 'delimited.', fr: 'caller' } },
      { input: { id: '2', op: 'trailing.', fr: 'caller' } },
      { input: { id: '3', op: 'headerless.', fr: 'caller' } },
      { input: { id: '4', op: 'byReference.', fr: 'caller' } },
      { input: { id: '5', op: { 'setVal.': { n: 7 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { input: { id: '6', test: { get: '~a' }, fr: 't' } },
      { output: { id: '6', ty: 'Integer', re: 7, to: 't' } },
      { input: { id: '7', test: { get: '~b' }, fr: 't' } },
      { output: { id: '7', ty: 'Integer', re: 7, to: 't' } },
      { input: { id: '8', test: { get: '~pings' }, fr: 't' } },
      { output: { id: '8', ty: 'Integer', re: 2, to: 't' } },
      { input: { id: '9', test: { get: '~viaRef' }, fr: 't' } },
      { output: { id: '9', ty: 'Integer', re: 7, to: 't' } },
    );
  });
});

describe('sub — compile errors', () => {
  it('a method spelling of a subscription is an ordinary bad call', () => {
    expect(() => compileSource(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe (v) { last <- v } }
    `)).toThrow();
  });

  it('a method spelling with args is an ordinary bad call', () => {
    expect(() => compileSource(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe(p: 1) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('`subscribe` called as a function is an ordinary bad call', () => {
    expect(() => compileSource(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { subscribe(c.val) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('a reference names a function', () => {
    expect(() => compileSource(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { sub c.val, &nothing }
    `)).toThrow("'sub' with '&nothing': 'nothing' is not a function here");
  });

  it('`subscribe` is an ordinary name', () => {
    expect(() => compileSource(`
      @subscribe = () -> 1
      subscribe = () -> 2
      @go = () -> subscribe()
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Cross-file subscription — subscriber script subscribes to a remote actor
// declared by alias import. Tests capture the outbound `$sub` to the field
// on the wire, inject stubbed `re` replies that simulate the remote
// publisher, and verify the subscriber's handler state.
// ═══════════════════════════════════════════════════════════════════════════════

describe('subscribe — remote (unit test with stubbed publisher)', () => {
  it('subscribe@val message is posted to the remote alias', async () => {
    await createActor(subscriber, {
      expects: [
        { input: { id: '1', op: 'subRemote.', fr: 'caller' } },
        { output: expect.objectContaining({ op: '$sub', to: 'Remote:val' }) },
      ],
    });
  });

  it('stubbed initial re updates local state', async () => {
    await createActor(subscriber, {
      expects: [
        { input: { id: '1', op: 'subRemote.', fr: 'caller' } },
        { output: expect.objectContaining({ id: '1', op: '$sub', to: 'Remote:val' }) },
        { input: { id: '1', re: 7, ty: 'Integer' } },
        { input: { id: '2', test: { get: '~last' }, fr: 't' } },
        { output: { id: '2', ty: 'Integer', re: 7, to: 't' } },
      ],
    });
  });

  it('stubbed later re (simulated set notification) replays to handler', async () => {
    await createActor(subscriber, {
      expects: [
        { input: { id: '1', op: 'subRemote.', fr: 'caller' } },
        { output: expect.objectContaining({ id: '1', op: '$sub', to: 'Remote:val' }) },
        { input: { id: '1', re: 0, ty: 'Integer' } },
        { input: { id: '1', re: 5, ty: 'Integer' } },
        { input: { id: '1', re: 10, ty: 'Integer' } },
        { input: { id: '1', re: 42, ty: 'Integer' } },
        { input: { id: '2', test: { get: '~last' }, fr: 't' } },
        { output: { id: '2', ty: 'Integer', re: 42, to: 't' } },
      ],
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Interop — two separately compiled actors, manually shepherded.
//
// The test spawns publisher and subscriber independently and routes messages
// between them in the test body, so each step's wire shape is asserted. For
// wiring by name, see runActors (helpers.js).
// ═══════════════════════════════════════════════════════════════════════════════

describe('subscribe — interop (two actors, manually shepherded)', () => {
  // What each actor posts to the other is delivered to it, \`fr\` the sender.
  it('subscriber receives initial value then replay on set from publisher', async () => {
    const pub = await createActor(script);
    const sub = await createActor(subscriber);

    // 1. Subscribe: caller -> sub. sub posts $sub to pub; pub replies with re: 0,
    //    and sub's persistent handler runs, last <- 0.
    await expectActorBehavior(sub,
      { input: { id: '1', op: 'subPub.', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: '$sub', to: 'pub:val' }) },
    );
    await expectActorBehavior(pub,
      { input: { id: '1', op: '$sub', to: 'pub:val', fr: 'sub' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'sub', fr: 'pub:val' } },
    );
    await expectActorBehavior(sub,
      { input: { id: '1', 'ty': 'Integer', re: 0, to: 'sub', fr: 'pub' } },
    );

    // 2. Set: caller -> sub. sub posts $set. 77 to pub; pub notifies sub with
    //    re: 77 on the subscription id, and sub's handler runs, last <- 77.
    await expectActorBehavior(sub,
      { input: { id: '2', op: { 'setPub.': { n: 77 } }, 'ty': { n: 'Integer' }, fr: 'caller' } },
      { output: expect.objectContaining({ op: { '$set.': 77 }, to: 'pub:val', 'ty': 'Integer' }) },
    );
    await expectActorBehavior(pub,
      { input: { op: { '$set.': 77 }, to: 'pub:val', 'ty': 'Integer', fr: 'sub' } },
      { output: { id: '1', 'ty': 'Integer', re: 77, to: 'sub', fr: 'pub:val' } },
    );
    await expectActorBehavior(sub,
      { input: { id: '1', 'ty': 'Integer', re: 77, to: 'sub', fr: 'pub' } },
      // 3. Read: sub's last is 77.
      { input: { id: '3', test: { get: '~last' }, fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 77, to: 't' } },
    );
  });
});
