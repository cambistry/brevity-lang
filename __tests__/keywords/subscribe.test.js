import { expectBehavior, createActor, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// subscribe@<cell> — long-lived correlation. Initial `re` is the current value;
// every subsequent set@<cell> replays a new `re` to each registered subscriber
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

describe('subscribe — initial value', () => {
  it('integer cell: first re carries current value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [0], to: 'c', from: ':val' } },
    );
  });

  it('text cell: first re carries current text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':label', from: 'c' } },
      { output: { id: '1', 'ty': ['Text'], re: ['hi'], to: 'c', from: ':label' } },
    );
  });

  it('boolean cell: first re carries current flag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':flag', from: 'c' } },
      { output: { id: '1', 'ty': ['Boolean'], re: [false], to: 'c', from: ':flag' } },
    );
  });
});

describe('subscribe — replay on set', () => {
  it('set after subscribe replays new value with same id', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: '$sub', to: ':val', from: 'c' } },
      { output: { id: '9', 'ty': ['Integer'], re: [0], to: 'c', from: ':val' } },
      { input: { op: [[7], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: '9', 'ty': ['Integer'], re: [7], to: 'c', from: ':val' } },
    );
  });

  it('multiple sets each replay', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [0], to: 'c', from: ':val' } },
      { input: { op: [[10], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [10], to: 'c', from: ':val' } },
      { input: { op: [[20], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [20], to: 'c', from: ':val' } },
      { input: { op: [[30], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [30], to: 'c', from: ':val' } },
    );
  });

  it('text cell replays on set', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: '$sub', to: ':label', from: 'c' } },
      { output: { id: '5', 'ty': ['Text'], re: ['hi'], to: 'c', from: ':label' } },
      { input: { op: [['bye'], '$set'], to: ':label', 'ty': [['Text']], from: 'c' } },
      { output: { id: '5', 'ty': ['Text'], re: ['bye'], to: 'c', from: ':label' } },
    );
  });
});

describe('subscribe — multiple subscribers', () => {
  it('two subscribers each receive replays under their own ids', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: '$sub', to: ':val', from: 'a' } },
      { output: { id: 'A', 'ty': ['Integer'], re: [0], to: 'a', from: ':val' } },
      { input: { id: 'B', op: '$sub', to: ':val', from: 'b' } },
      { output: { id: 'B', 'ty': ['Integer'], re: [0], to: 'b', from: ':val' } },
      { input: { op: [[42], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: 'A', 'ty': ['Integer'], re: [42], to: 'a', from: ':val' } },
      { output: { id: 'B', 'ty': ['Integer'], re: [42], to: 'b', from: ':val' } },
    );
  });
});

describe('subscribe — independence from get', () => {
  it('subscribe does not interfere with normal get/set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [0], to: 'c', from: ':val' } },
      { input: { op: [[5], '$set'], to: ':val', 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [5], to: 'c', from: ':val' } },
      { input: { id: '2', op: 'val', from: 'c' } },
      { output: { id: '2', 'ty': ['Integer'], re: [5], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Call-site syntax — `sub <child>.<field>, (v) { body }`
//
// Covers the Brevity source-level subscribe expression against a locally-
// defined actor. The caller posts `subscribe@<field>` to the child, registers
// a persistent handler on its own side, and each incoming `re` dispatches to
// the handler body with `v` bound to the new value.
// ═══════════════════════════════════════════════════════════════════════════════

describe('subscribe — call-site syntax', () => {
  // Module-level `c = C()` keeps the child actor alive across calls. Tests
  // drive the actor with external messages (subscribe, set, read) so the
  // event loop processes pending notifications between invocations.
  const callSiteScript = `
    C = * { @val *Integer = 0 }

    c = C()
    last *Integer = 0

    @doSubscribe. = { sub c.val, (v) { last <- v } }

    @setVal. = (n: Integer) { c.val <- n }

    @readLast = () -> :last as Integer
  `;

  it('handler captures initial value after subscribe', async () => {
    await expectBehavior(callSiteScript,
      { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
      { input: { id: '2', op: 'readLast', from: 'caller' } },
      { output: { id: '2', 'ty': [{ last: 'Integer' }], re: [{ last: 0 }], to: 'caller' } },
    );
  });

  it('handler re-runs when the subscribed cell is set', async () => {
    await expectBehavior(callSiteScript,
      { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
      { input: { id: '2', op: [[{ n: 42 }], 'setVal.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' } },
      { input: { id: '3', op: 'readLast', from: 'caller' } },
      { output: { id: '3', 'ty': [{ last: 'Integer' }], re: [{ last: 42 }], to: 'caller' } },
    );
  });

  it('handler captures the latest value across multiple sets', async () => {
    await expectBehavior(callSiteScript,
      { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
      { input: { id: '2', op: [[{ n: 5 }], 'setVal.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' } },
      { input: { id: '3', op: [[{ n: 10 }], 'setVal.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' } },
      { input: { id: '4', op: [[{ n: 99 }], 'setVal.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' } },
      { input: { id: '5', op: 'readLast', from: 'caller' } },
      { output: { id: '5', 'ty': [{ last: 'Integer' }], re: [{ last: 99 }], to: 'caller' } },
    );
  });
});

// `sub` takes the forms `over` takes, with a function or a reference to one as its
// handler. The handler's header takes any subset of the delivered value, none
// included: a ping that something changed.
describe('sub — its forms', () => {
  const formsScript = `
    C = * { @val *Integer = 0 }

    c = C()
    a *Integer = 0
    b *Integer = 0
    pings *Integer = 0
    viaRef *Integer = 0

    keep. = (v Integer) { viaRef <- v }

    @delimited. = { sub(c.val, (v) { a <- v }) }
    @trailing. = { sub(c.val) (v) { b <- v } }
    @headerless. = { sub c.val, () { pings <- pings + 1 } }
    @byReference. = { sub c.val, &keep. }

    @setVal. = (n: Integer) { c.val <- n }

    @read = () -> a: a, b: b, pings: pings, viaRef: viaRef
  `;

  it('each form subscribes, and each handler runs on the first delivery and each write', async () => {
    await expectBehavior(formsScript,
      { input: { id: '1', op: 'delimited.', from: 'caller' } },
      { input: { id: '2', op: 'trailing.', from: 'caller' } },
      { input: { id: '3', op: 'headerless.', from: 'caller' } },
      { input: { id: '4', op: 'byReference.', from: 'caller' } },
      { input: { id: '5', op: [[{ n: 7 }], 'setVal.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' } },
      { input: { id: '6', op: 'read', from: 'caller' } },
      { output: { id: '6', 'ty': [{ a: 'Integer', b: 'Integer', pings: 'Integer', viaRef: 'Integer' }], re: [{ a: 7, b: 7, pings: 2, viaRef: 7 }], to: 'caller' } },
    );
  });
});

describe('sub — compile errors', () => {
  const C = 'C = * { @val *Integer = 0 }\nc = C()\nlast *Integer = 0\n';

  it('a method spelling of a subscription is an ordinary bad call', () => {
    expect(() => compileSource(`${C}@go. = { c.val.subscribe (v) { last <- v } }\n`)).toThrow();
  });

  it('a method spelling with args is an ordinary bad call', () => {
    expect(() => compileSource(`${C}@go. = { c.val.subscribe(p: 1) (v) { last <- v } }\n`)).toThrow();
  });

  it('`subscribe` called as a function is an ordinary bad call', () => {
    expect(() => compileSource(`${C}@go. = { subscribe(c.val) (v) { last <- v } }\n`)).toThrow();
  });

  it('a reference names a function', () => {
    expect(() => compileSource(`${C}@go. = { sub c.val, &nothing }\n`)).toThrow("'sub' with '&nothing': 'nothing' is not a function here");
  });

  it('`subscribe` is an ordinary name', () => {
    expect(() => compileSource('@subscribe = () -> 1\nsubscribe = () -> 2\n@go = () -> subscribe()\n')).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Cross-file subscription — subscriber script subscribes to a remote actor
// declared by alias import. Tests capture the outbound subscribe@<field>
// request on the wire, inject stubbed `re` replies that simulate the remote
// publisher, and verify the subscriber's handler state.
// ═══════════════════════════════════════════════════════════════════════════════

describe('subscribe — remote (unit test with stubbed publisher)', () => {
  const remoteScript = `
    use Remote = "Remote" as { val *Integer }

    last *Integer = 0

    @doSubscribe. = { sub Remote.val, (v) { last <- v } }

    @readLast = () -> :last as Integer
  `;

  it('subscribe@val message is posted to the remote alias', async () => {
    await createActor(remoteScript, {
      expects: [
        { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
        { output: expect.objectContaining({ op: '$sub', to: 'Remote:val' }) },
      ],
    });
  });

  it('stubbed initial re updates local state', async () => {
    await createActor(remoteScript, {
      expects: [
        { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
        { output: expect.objectContaining({ id: '1', op: '$sub', to: 'Remote:val' }) },
        { input: { id: '1', re: [7] } },
        { input: { id: '2', op: 'readLast', from: 'caller' } },
        { output: { id: '2', 'ty': [{ last: 'Integer' }], re: [{ last: 7 }], to: 'caller' } },
      ],
    });
  });

  it('stubbed later re (simulated set notification) replays to handler', async () => {
    await createActor(remoteScript, {
      expects: [
        { input: { id: '1', op: 'doSubscribe.', from: 'caller' } },
        { output: expect.objectContaining({ id: '1', op: '$sub', to: 'Remote:val' }) },
        { input: { id: '1', re: [0] } },
        { input: { id: '1', re: [5] } },
        { input: { id: '1', re: [10] } },
        { input: { id: '1', re: [42] } },
        { input: { id: '2', op: 'readLast', from: 'caller' } },
        { output: { id: '2', 'ty': [{ last: 'Integer' }], re: [{ last: 42 }], to: 'caller' } },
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
  // Drain `srcActor.posts` for messages addressed to `dstAddr` that appeared
  // after `srcPrev`, and deliver each one to `dstActor.sendAsync(...)` tagged
  // with `from: srcAddr`. Returns the new srcPrev watermark.
  //
  // Matches `to: 'dstAddr'` and `to: 'dstAddr:selector'` (a `to` is always bare).
  function toAliasOf(toStr) {
    return typeof toStr === 'string' ? toStr.split(':')[0] : null;
  }
  async function routeNew(srcActor, srcPrev, dstAddr, srcAddr, dstActor) {
    const fresh = srcActor.posts.slice(srcPrev);
    for (const msg of fresh) {
      if (toAliasOf(msg.to) === dstAddr) {
        await dstActor.sendAsync({ ...msg, from: srcAddr });
      }
    }
    return srcActor.posts.length;
  }

  it('subscriber receives initial value then replay on set from publisher', async () => {
    const publisher = `@val *Integer = 0`;
    const subscriber = `
      use pub = "pub" as { val *Integer }

      last *Integer = 0

      @doSubscribe. = { sub pub.val, (v) { last <- v } }
      @setPub. = (n: Integer) { pub.val <- n }
      @readLast = () -> :last as Integer
    `;

    const pub = await createActor(publisher);
    const sub = await createActor(subscriber);
    let pubPrev = pub.posts.length;
    let subPrev = sub.posts.length;

    // 1. Subscribe: caller -> sub. sub posts subscribe@val to pub.
    await sub.sendAsync({ id: '1', op: 'doSubscribe.', from: 'caller' });
    await routeNew(sub, subPrev, 'pub', 'sub', pub);
    //    pub replies with re:[0] addressed back to sub.
    pubPrev = await routeNew(pub, pubPrev, 'sub', 'pub', sub);
    //    sub's persistent handler runs, last <- 0.
    subPrev = sub.posts.length;

    // 2. Set: caller -> sub. sub posts set@val(77) to pub.
    await sub.sendAsync({ id: '2', op: [[{ n: 77 }], 'setPub.'], 'ty': [[{ n: 'Integer' }]], from: 'caller' });
    await routeNew(sub, subPrev, 'pub', 'sub', pub);
    //    pub mutates state, notifies sub with re:[77] on the subscription id.
    await routeNew(pub, pubPrev, 'sub', 'pub', sub);
    //    sub's handler runs, last <- 77.
    const finalSubPrev = sub.posts.length;

    // 3. Read: caller -> sub. sub replies with {last: 77} to caller.
    await sub.sendAsync({ id: '3', op: 'readLast', from: 'caller' });
    const readReply = sub.posts.slice(finalSubPrev).find(p => p.id === '3');
    expect(readReply).toEqual(expect.objectContaining({
      id: '3', re: [{ last: 77 }], to: 'caller',
    }));
  });
});
