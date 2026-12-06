import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Binding a remote call's reply. `x T = r.m()` binds the reply's single
// unnamed value; `:x T = r.m()` destructures its named `x`. The local's name
// never selects a named field of the reply — that was a leniency (the mirror
// of the positional→named fallback removed in c6fe13e).
// ═══════════════════════════════════════════════════════════════════════════════

// A file that constructs `Thing` as it starts: each test first answers that `#new`.
const CONSTRUCTED = `
  use Thing = "./thing" as *(a: Integer) -> {
    get () -> (Integer)
    pair () -> (x: Integer)
  }

  t = Thing(a: 5)

  @typed = { x Integer = t.get(); return a1: x }
  @untyped = { x = t.get(); return a1: x }
  @named = { :x Integer = t.pair(); return a1: x }
  @untypedPair = { x = t.pair(); return a1: x }
`;

// Everything else constructs nothing as it starts.
const script = `
  use Thing = "./thing" as *(a: Integer) -> {
    get () -> (Integer)
    pair () -> (x: Integer)
  }
  use :count = "./counter"

  type Call(Integer, fn: (value: Integer) -> (Integer))

  C = *{ @seven = { 7 } }
  Named = *{ @seven = () -> seven: 7 }

  @typed = { t = Thing(a: 5); x Integer = t.get(); return a1: x }
  @untyped = { t = Thing(a: 5); x = t.get(); return a1: x }
  @named = { t = Thing(a: 5); :x Integer = t.pair(); return a1: x }

  @readCount = { n Integer = count; return a1: n }

  @call = (c: Call) -> { arg, ... = ...c; out Integer = c.fn(arg); return a1: out }

  @run = { cs List = [C(), C()]; xs List = over(cs) (c) -> { c.seven() }; return a1: xs }
  @runNamed = { cs List = [Named()]; xs List = over(cs) (c) -> { c.seven() }; return a1: xs }
`;
const compileOptions = { remotes: [{ path: './counter', service: { public: { count: [{ re: ['Integer'], writes: false }] } } }] };

describe('remote actor (constructor-block construction)', () => {
  it('x T = r.m() binds a one-element positional reply', async () => {
    const actor = await createActor(CONSTRUCTED, {
      expects: [{ output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'typed', from: 'caller' } },
      { output: expect.objectContaining({ op: 'get', to: 'Thing/1' }) },
      { input: { id: '2', re: [17], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });

  it('x = r.m() (untyped) binds the unnamed reply', async () => {
    const actor = await createActor(CONSTRUCTED, {
      expects: [{ output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'untyped', from: 'caller' } },
      { output: expect.objectContaining({ op: 'get', to: 'Thing/1' }) },
      { input: { id: '2', re: [17], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });

  it(':x T = r.m() destructures a named reply', async () => {
    const actor = await createActor(CONSTRUCTED, {
      expects: [{ output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'named', from: 'caller' } },
      { output: expect.objectContaining({ op: 'pair', to: 'Thing/1' }) },
      { input: { id: '2', re: [{ x: 17 }], ty: [{ x: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });
});

describe('remote actor (handler-local construction)', () => {
  it('x T = r.m() binds the unnamed reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'typed', from: 'caller' } },
      { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { output: expect.objectContaining({ to: 'Thing/1' }) },
      { input: { id: '2', re: [17], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });

  it('x = r.m() (untyped) binds the unnamed reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'untyped', from: 'caller' } },
      { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { output: expect.objectContaining({ to: 'Thing/1' }) },
      { input: { id: '2', re: [17], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });

  it(':x T = r.m() destructures a named reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'named', from: 'caller' } },
      { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { output: expect.objectContaining({ to: 'Thing/1' }) },
      { input: { id: '2', re: [{ x: 17 }], ty: [{ x: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });
});

describe('remote reply carrying only a field named like the local — not a single value', () => {
  it('x T = r.m() is a compile error, since the doc shows only a named field', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as *(a: Integer) -> {
        get () -> (Integer)
        pair () -> (x: Integer)
      }
      t = Thing(a: 5)
      @go = { x Integer = t.pair(); return a1: x }
    `)).toThrow(/returns only named fields \(x\)/);
  });

  it('x = r.m() (untyped)', async () => {
    const actor = await createActor(CONSTRUCTED, {
      expects: [{ output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<Thing/1>'], 'ty': ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'untypedPair', from: 'caller' } },
      { output: expect.objectContaining({ op: 'pair', to: 'Thing/1' }) },
      { input: { id: '2', re: [{ x: 17 }], ty: [{ x: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', ex: { untypedPair: "'x': the destructure got 0 values for 1" }, to: 'caller' }) },
    );
  });
});

describe('destructured service member — bare read', () => {
  it('binds the unnamed reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'readCount', from: 'caller' } },
      { output: expect.objectContaining({ op: 'count', to: './counter' }) },
      { input: { id: '1', re: [17], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '99', re: [{ a1: 17 }], to: 'caller' }) },
    );
  });

  it('a reply carrying only a field named like the local is not a single value', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'readCount', from: 'caller' } },
      { output: expect.objectContaining({ op: 'count', to: './counter' }) },
      { input: { id: '1', re: [{ n: 17 }], ty: [{ n: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', ex: { readCount: "'n': the destructure got 0 values for 1" }, to: 'caller' }) },
    );
  });
});

describe('reference-field callback — typed bind', () => {
  it('binds the unnamed reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '50', op: [[{ c: [200, { fn: '#<caller:cb>' }] }], 'call'], 'ty': [[{ c: ':Call' }]], from: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: [[200], 'cb'], to: 'caller:cb' }) },
      { input: { id: '1', re: [999], 'ty': ['Integer'] } },
      { output: expect.objectContaining({ id: '50', re: [{ a1: 999 }], to: 'caller' }) },
    );
  });

  it('a reply carrying only a field named like the local is not a single value', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '50', op: [[{ c: [200, { fn: '#<caller:cb>' }] }], 'call'], 'ty': [[{ c: ':Call' }]], from: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: [[200], 'cb'], to: 'caller:cb' }) },
      { input: { id: '1', re: [{ out: 999 }], ty: [{ out: 'Integer' }] } },
      { output: expect.objectContaining({ id: '50', ex: { call: "'out': the destructure got 0 values for 1" }, to: 'caller' }) },
    );
  });
});

describe('actor ref in a lambda — call in tail position', () => {
  it('returns the unnamed reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'run', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ a1: [7, 7] }] }) },
    );
  });

  it('a reply carrying only a field named after the method is not a single value', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'runNamed', from: 'c' } },
      { output: expect.objectContaining({ id: '1', ex: { 'runNamed': 'error' } }) },
    );
  });
});
