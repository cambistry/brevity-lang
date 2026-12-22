import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Dependency injection — class form
//
// A file declares an external dependency with `use`. When the declaration
// includes a constructor profile, the file can construct actors of that
// dependency at top level:
//
//   use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
//
//   t = Thing(a: 5)
//
//   @go = { :value Integer = t.get(); return :value }
//
// Construction emits a `$new` message addressed to the dependency. The
// reply carries the new actor's address in angle-delimited `re`.
// Subsequent method calls on the local handle route to that actor address.
//
// Three declaration shapes are supported:
//
//   use Alias = "…" as (ctor) -> *{ iface }   a claimed constructor (compile-time check)
//   use Alias = "…"                           unclaimed: its document is its type
//   Coerced = Alias as (ctor) -> *{ iface }   coercion of a dep to a typed class
//
// This file replaces the older `constructs` keyword.
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Phase 1: explicit class form — compile-time ────────────────────────────

describe('explicit form — compilation', () => {
  it('single dependency with explicit class header compiles', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{
        get () -> (value: Integer)
      }

      t = Thing(a: 5)

      @go = { :value Integer = t.get(); return :value }
    `)).not.toThrow();
  });

  it('empty class params *() compiles', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as () -> *{ ping. () => . }

      t = Thing()

      @go. = { t.ping... }
    `)).not.toThrow();
  });

  it('multiple dependencies with class headers compile', () => {
    expect(() => compileSource(`
      use DB = "./db" as (host: Text) -> *{ lookup (key: Text) -> (value: Text) }
      use Cache = "./cache" as (size: Integer) -> *{ get (key: Text) -> (value: Text) }

      db = DB(host: "localhost")
      cache = Cache(size: 100)

      @go = (
        key: Text
      ) -->
        :value Text = cache.get(:key)
        return :value
      end @go
    `)).not.toThrow();
  });
});

// ─── The runtime fixtures ───────────────────────────────────────────────────
//
// Three files. STARTING constructs and asks as it starts: each of its tests sees
// those four emissions first (createActor's `expects`, with the cursor at 0) and
// answers them, in order, before its own steps. HANDLERS and BODY_FORM construct
// and ask only inside handlers; BODY_FORM is apart because its handlers flatten
// `Math`'s names, which HANDLERS' header spreads already bind at file level.
// Each test has its own dependency alias and path.

const STARTING = `
  use Thing = "./thing" as (a: Integer) -> *{
    get () -> (value: Integer)
    ping. () => .
  }
  use Tagged = "./tagged" as (tag: Text) -> *{
    ping () -> (ok: Text)
  }
  use Doubler::double

  t = Thing(a: 5)

  a = Tagged(tag: "first")
  b = Tagged(tag: "second")

  r Integer = double(2)

  @go = { :value Integer = t.get(); return :value }
  @notify. = { t.ping... }

  @ping_a = () -->
    :ok Text = a.ping()
    return :ok
  end @ping_a
  @ping_b = () -->
    :ok Text = b.ping()
    return :ok
  end @ping_b
`;

const HANDLERS = `
  use Calc = "./calc" as (base: Integer) -> *{
    double (n: Integer) -> (result: Integer)
  }
  use Thing = "./thing" as (a: Integer) -> *{
    get () -> (value: Integer)
    ping. () => .
  }
  use Unclaimed = "./unclaimed"
  use Raw = "./raw"
  use ... = Math
  use double: D, ... = Math2

  Coerced = Raw as (a: Integer) -> *{ get () -> (value: Integer) }

  @compute = (
    n: Integer
  ) -->
    m = Calc(base: 0)
    :result Integer = m.double(:n)
    return answer: result + 1
  end @compute

  @spawn. = {
    t = Thing(a: 5)
  }

  @spawnAndGet = () -->
    t = Thing(a: 5)
    :value Integer = t.get()
    return :value
  end @spawnAndGet

  @unclaimed = () -->
    u = Unclaimed(a: 5)
    :value Integer = u.get()
    return :value
  end @unclaimed

  @coerced = () -->
    thing = Coerced(a: 5)
    :value Integer = thing.get()
    return :value
  end @coerced

  @spread = {
    :result Integer = double(n: 5)
    return :result
  }

  @aliased = {
    :result Integer = D(n: 3)
    return :result
  }
`;

const BODY_FORM = `
  use Math

  @bodySpread = {
    (...) = Math
    :result Integer = double(n: 5)
    return :result
  }

  @bodyAliased = {
    double: d = Math
    :result Integer = d(n: 7)
    return :result
  }

  @namespace = {
    (...) = Math
    :result Integer = Math.inc(n: 5)
    return :result
  }
`;

const MATH_MANIFEST = {
  public: {
    double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
    inc: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
    dec: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
  },
};
const compileOptions = {
  remotes: [
    { path: 'Doubler', service: { public: { double: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } },
    { path: './unclaimed', service: {
      public: { $new: [{ args: [{ a: 'Integer' }], re: [':'], writes: false }] },
      instance: {
        public: { 'ping.': [{ writes: true }], get: [{ re: [{ value: 'Integer' }], writes: false }] },
      },
    } },
    { path: 'Math', service: MATH_MANIFEST },
    // Its `double` is aliased; `...` brings `square`, which nothing else here binds.
    { path: 'Math2', service: {
      public: {
        double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
        square: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      },
    } },
  ],
};

// ─── Phase 1: explicit class form — runtime ─────────────────────────────────

describe('explicit form — actor routing', () => {
  it('non-silent method call routes to actor address', async () => {
    const actor = await createActor(STARTING, {
      compileOptions,
      expects: [
        // The actor's construction emissions and its cell's request, then the test's replies
        { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'first' } }, to: './tagged' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'second' } }, to: './tagged' }) },
        { output: { id: '4', op: { double: 2 }, ty: 'Integer', to: 'Doubler' } },
      ],
    });
    await expectActorBehavior(actor,
      // Reply to `new` (id '1'), supplying the actor address
      { input: { id: '1', re: '#<./thing:1>', 'ty': './thing', fr: './thing' } },
      { input: { id: '2', re: '#<Tagged/A>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '3', re: '#<Tagged/B>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '4', re: 4, ty: 'Integer' } },
      // Trigger the user-facing handler
      { input: { id: '99', op: 'go', fr: 'caller' } },
      // First post after the cursor: t.get() routed to the actor
      { output: expect.objectContaining({ op: 'get', to: './thing:1' }) },
      // Reply to t.get() with the value
      { input: { id: '5', re: { value: 42 }, ty: { value: 'Integer' } } },
      // Final reply to the original caller
      { output: expect.objectContaining({ id: '99', re: { value: 42 }, to: 'caller' }) },
    );
  });

  it('silent method call routes to actor address', async () => {
    const actor = await createActor(STARTING, {
      compileOptions,
      expects: [
        { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'first' } }, to: './tagged' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'second' } }, to: './tagged' }) },
        { output: { id: '4', op: { double: 2 }, ty: 'Integer', to: 'Doubler' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<./thing:77>', 'ty': './thing', fr: './thing' } },
      { input: { id: '2', re: '#<Tagged/A>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '3', re: '#<Tagged/B>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '4', re: 4, ty: 'Integer' } },
      { input: { id: '2', op: 'notify.', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'ping.', to: './thing:77' }) },
    );
  });
});

describe('explicit form — multiple actors', () => {
  it('two actors of the same dep route to independent addresses', async () => {
    const actor = await createActor(STARTING, {
      compileOptions,
      expects: [
        { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'first' } }, to: './tagged' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'second' } }, to: './tagged' }) },
        { output: { id: '4', op: { double: 2 }, ty: 'Integer', to: 'Doubler' } },
      ],
    });
    await expectActorBehavior(actor,
      // Reply to the `new`s in seq order: id '2' = a, id '3' = b
      { input: { id: '1', re: '#<./thing:1>', 'ty': './thing', fr: './thing' } },
      { input: { id: '2', re: '#<Tagged/A>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '3', re: '#<Tagged/B>', 'ty': './tagged', fr: './tagged' } },
      { input: { id: '4', re: 4, ty: 'Integer' } },
      // Hit a
      { input: { id: '10', op: 'ping_a', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'ping', to: 'Tagged/A' }) },
      { input: { id: '5', re: { ok: 'A' }, ty: { ok: 'Text' } } },
      { output: expect.objectContaining({ id: '10', re: { ok: 'A' }, to: 'caller' }) },
      // Hit b
      { input: { id: '20', op: 'ping_b', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'ping', to: 'Tagged/B' }) },
      { input: { id: '6', re: { ok: 'B' }, ty: { ok: 'Text' } } },
      { output: expect.objectContaining({ id: '20', re: { ok: 'B' }, to: 'caller' }) },
    );
  });
});

describe('explicit form — full roundtrip', () => {
  it('construct, call method with arg, mock reply, return to caller', async () => {
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '7', op: { compute: { n: 5 } }, fr: 'tester', 'ty': { n: 'Integer' } } },
      { output: expect.objectContaining({ op: { $new: { base: 0 } }, to: './calc' }) },
      { input: { id: '1', re: '#<./calc:1>', 'ty': './calc', fr: './calc' } },
      { output: expect.objectContaining({ op: { double: { n: 5 } }, to: './calc:1' }) },
      { input: { id: '2', re: { result: 10 }, ty: { result: 'Integer' } } },
      { output: expect.objectContaining({ id: '7', re: { answer: 11 }, to: 'tester' }) },
    );
  });
});

describe('explicit form — deferred (function-body) construction', () => {
  it('construction inside a handler emits `new` lazily', async () => {
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'spawn.', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
      { input: { id: '1', re: '#<./thing:1>', 'ty': './thing', fr: './thing' } },
    );
  });

  it('construction + method call inside one handler', async () => {
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'spawnAndGet', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
      { input: { id: '1', re: '#<./thing:42>', 'ty': './thing', fr: './thing' } },
      { output: expect.objectContaining({ op: 'get', to: './thing:42' }) },
      { input: { id: '2', re: { value: 17 }, ty: { value: 'Integer' } } },
      { output: expect.objectContaining({ id: '99', re: { value: 17 }, to: 'caller' }) },
    );
  });
});

describe('explicit form — class arg validation', () => {
  it('rejects wrong class arg type', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: "not-an-int")

      @go. = { t.ping... }
    `)).toThrow(/expected Integer, got Text/);
  });

  it('rejects extra class args', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: 5, b: 99)

      @go. = { t.ping... }
    `)).toThrow(/don't match|unexpected/i);
  });

  it('rejects missing class args', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer, b: Text) -> *{ ping. () => . }

      t = Thing(a: 5)

      @go. = { t.ping... }
    `)).toThrow(/don't match|missing/i);
  });

  it('checks a positional class arg by its place', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (Integer, Text) -> *{ get () -> (value: Integer) }

      @go = { Thing(1, 2).get() }
    `)).toThrow("'Thing()' constructor arg 2: expected Text, got Integer");
  });

  it('checks a class arg by the type of the name given', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (Integer) -> *{ get () -> (value: Integer) }

      @go = (s Text) -> { Thing(s).get() }
    `)).toThrow("'Thing()' constructor arg 1: expected Integer, got Text");
  });

  it('takes a named positional entry by its place or its name', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (seed Integer) -> *{ get () -> (value: Integer) }

      @go = { Thing(4).get() }
    `)).not.toThrow();
    expect(() => compileSource(`
      use Thing = "./thing" as (seed Integer) -> *{ get () -> (value: Integer) }

      @go = { Thing("x").get() }
    `)).toThrow("'Thing()' constructor arg 'seed': expected Integer, got Text");
    expect(() => compileSource(`
      use Thing = "./thing" as (seed Integer) -> *{ get () -> (value: Integer) }

      @go = { Thing(seed: "x").get() }
    `)).toThrow("'Thing()' constructor arg 'seed': expected Integer, got Text");
  });

  it('checks a coercion\'s positional class arg', () => {
    expect(() => compileSource(`
      use Raw = "./thing"
      T = Raw as (Integer) -> *{ get () -> (value: Integer) }

      @go = { T("x").get() }
    `)).toThrow("'T()' constructor arg 1: expected Integer, got Text");
  });

  it('checks a call of a param typed by a profile', () => {
    expect(() => compileSource(`
      make = (k (Integer) -> *{ x () -> (Integer) }) -> {
        n = k("x")
        x Integer = n.x()
        return x
      }
      @go = { 1 }
    `)).toThrow("'k()' constructor arg 1: expected Integer, got Text");
  });

  it('takes a public class as a bare profile entry', () => {
    expect(() => compileSource(`
      @N = actor {
        @get = { 1 }
      }
      make = (k (@N) -> *{ x () -> (Integer) }) -> {
        n = k(3)
        x Integer = n.x()
        return x
      }
      @go = { 1 }
    `)).toThrow("'k()' constructor arg 1: expected @N, got Integer");
  });

  it('takes a subclass\'s instance for a class entry, positional or named, of a use or a param', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> x }
      U = T ^ (x Integer, y Integer) -> *{ super(x) }
      use Thing = "./thing" as (T) -> *{ get () -> (value: Integer) }
      @go = (u U) -> { Thing(u).get() }
    `)).not.toThrow();
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> x }
      U = T ^ (x Integer, y Integer) -> *{ super(x) }
      use Thing = "./thing" as (t: T) -> *{ get () -> (value: Integer) }
      @go = (u U) -> { Thing(t: u).get() }
    `)).not.toThrow();
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> x }
      U = T ^ (x Integer, y Integer) -> *{ super(x) }
      make = (k (T) -> *{ x () -> (Integer) }, u U) -> {
        n = k(u)
        x Integer = n.x()
        return x
      }
      @go = { 1 }
    `)).not.toThrow();
  });

  it('checks a call of a class constructor\'s param typed by a profile', () => {
    expect(() => compileSource(`
      C = (k (Integer) -> *{ get () -> (value: Integer) }) -> *{
        @m = {
          n = k("x")
          return n.get()
        }
      }
      @go = { 1 }
    `)).toThrow("'k()' constructor arg 1: expected Integer, got Text");
  });

  it('checks a profile param\'s call by the type of a typed local given', () => {
    expect(() => compileSource(`
      make = (k (Integer) -> *{ x () -> (Integer) }) -> {
        s Text = "x"
        n = k(s)
        x Integer = n.x()
        return x
      }
      @go = { 1 }
    `)).toThrow("'k()' constructor arg 1: expected Integer, got Text");
  });

  it('rejects construction against (Alias) { iface } service-only form', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as { ping. () => . }

      t = Thing()

      @go. = { t.ping... }
    `)).toThrow(/no constructor signature/);
    // (error message preserved verbatim from compiler output)
  });
});

describe('explicit form — method call validation', () => {
  it('rejects undefined method on inline interface', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: 5)

      @go. = { t.missing() }
    `)).toThrow(/has no function 'missing'/);
  });

  it('rejects wrong arg type at method call site', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ call. (msg: Text) => . }

      t = Thing(a: 5)

      @go. = { n Integer = 42; t.call(msg: n)... }
    `)).toThrow(/expected Text, got Integer/);
  });

  it('rejects returning silent method call', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ fire. () => . }

      t = Thing(a: 5)

      @go = () -> t.fire.()
    `)).toThrow(/silent/);
  });
});

// ─── Phase 2a: an unclaimed dependency ──────────────────────────────────────

describe('constructor block — calls are checked as in a handler body', () => {
  const GREETER_MANIFEST = { public: { greet: [{ args: [{ name: 'Text' }], re: ['Text'], writes: false }] } };
  const remotes = [{ path: './greeter', service: GREETER_MANIFEST }];

  it('a call the manifest declares → compiles', () => {
    expect(() => compileSource(`
      use Greeter = "./greeter"
      x = Greeter.greet(name: "a")
    `, { remotes })).not.toThrow();
  });

  it('a call the manifest lacks → compile error', () => {
    expect(() => compileSource(`
      use Greeter = "./greeter"
      x = Greeter.gret(name: "a")
    `, { remotes })).toThrow(/'Greeter' has no function 'gret'/);
  });

  it('a bare call statement the manifest lacks → compile error', () => {
    expect(() => compileSource(`
      use Greeter = "./greeter"
      Greeter.gret(name: "a")
    `, { remotes })).toThrow(/'Greeter' has no function 'gret'/);
  });

  it('a wrong arg type → compile error', () => {
    expect(() => compileSource(`
      use Greeter = "./greeter"
      x = Greeter.greet(name: 5)
    `, { remotes })).toThrow(/named arg 'name': expected Text, got Integer/);
  });

  it('a method a local class lacks → compile error', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      t = T(1)
      y = t.zz()
    `)).toThrow(/'T' has no method 'zz'/);
  });
});

describe('an unclaimed dependency — requires a document', () => {
  it('throws without options.remotes', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });

  it('with construction, throws without options.remotes', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      t = Thing(a: 5)

      @go. = { t.ping... }
    `)).toThrow(/has no type/);
  });
});

describe('an unclaimed dependency — document from options.remotes', () => {
  const ctorManifest = {
    public: { $new: [{ args: [{ a: 'Integer' }], re: [':'], writes: false }] },
    instance: {
      public: { 'ping.': [{ writes: true }], get: [{ re: [{ value: 'Integer' }], writes: false }] },
    },
  };

  it('compiles when a constructor document is supplied via options.remotes', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      t = Thing(a: 5)

      @go. = { t.ping... }
    `, { remotes: [{ path: './thing', service: ctorManifest }] })).not.toThrow();
  });

  it('validates constructor args against the document', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      t = Thing(a: "not-an-int")

      @go. = { t.ping... }
    `, { remotes: [{ path: './thing', service: ctorManifest }] })).toThrow(/expected Integer, got Text/);
  });

  it('validates method calls against the document', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      t = Thing(a: 5)

      @go. = { t.missing() }
    `, { remotes: [{ path: './thing', service: ctorManifest }] })).toThrow(/has no function 'missing'/);
  });

  it('constructs, and a method call routes to the new actor\'s address', async () => {
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '50', op: 'unclaimed', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './unclaimed' }) },
      { input: { id: '1', re: '#<./unclaimed:9>', 'ty': './unclaimed', fr: './unclaimed' } },
      { output: expect.objectContaining({ op: 'get', to: './unclaimed:9' }) },
      { input: { id: '2', re: { value: 17 }, ty: { value: 'Integer' } } },
      { output: expect.objectContaining({ id: '50', re: { value: 17 }, to: 'caller' }) },
    );
  });
});

// ─── Phase 2b: coercion to typed class ──────────────────────────────────────

describe('coercion to typed class — compilation', () => {
  it('coercion of a dep to a typed class compiles', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }

      thing = Coerced(a: 5)

      @go = { :value Integer = thing.get(); return :value }
    `)).not.toThrow();
  });

  it('coercion validates class args', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }

      thing = Coerced(a: "not-an-int")

      @go. = { thing.get() }
    `)).toThrow(/expected Integer, got Text/);
  });

  it('coercion validates method calls', () => {
    expect(() => compileSource(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }

      thing = Coerced(a: 5)

      @go. = { thing.missing() }
    `)).toThrow(/has no function 'missing'/);
  });
});

describe('coercion to typed class — runtime', () => {
  it('`new` is addressed to underlying dep, methods route to its actor', async () => {
    // `new` must go to './raw' (the underlying dep), not 'Coerced'.
    // The actor address from that reply is what subsequent method calls
    // route to.
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '7', op: 'coerced', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './raw' }) },
      // `new` is addressed to the underlying dep './raw', so the reply
      // arrives under id '1' and supplies the actor address.
      { input: { id: '1', re: '#<./raw:42>', 'ty': './raw', fr: './raw' } },
      // The actor address came from the Raw reply, not 'Coerced/...'
      { output: expect.objectContaining({ op: 'get', to: './raw:42' }) },
      { input: { id: '2', re: { value: 99 }, ty: { value: 'Integer' } } },
      { output: expect.objectContaining({ id: '7', re: { value: 99 }, to: 'caller' }) },
    );
  });
});

// ─── DI spread operator — `use ... =` flattens interface into local scope ───
//
// `use ... = Name` expands at validate time into a destructure entry per op
// in Name's remote manifest, letting the body call each op bare (no
// `Name.op(...)` prefix). Explicit entries before `...` alias or discard
// specific names (`use double: D, ... = Name`, `use dubble: _, ... = Name`); `...` supplies "everything else." The spread variant
// consumes the module binding — `Name` is no longer in scope.
//
// Spread semantics are target-agnostic (everything runs through the shared
// validator and codegen's destructured-member routing), so these tests are
// target-agnostic too.

describe('destructure entries — must be exported by the manifest', () => {
  const MATH_MANIFEST = {
    public: {
      double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      inc: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
    },
  };
  const remotes = [{ path: 'Math', service: MATH_MANIFEST }];

  it('an op the manifest declares → compiles', () => {
    expect(() => compileSource(`
      use Math::double
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes })).not.toThrow();
  });

  it('an op the manifest lacks → compile error names it and the dependency', () => {
    expect(() => compileSource(`
      use Math::dubble
      @go = {
        :result Integer = dubble(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math' \(available: double, inc\)/);
  });

  it('an unused misspelled entry is still an error', () => {
    expect(() => compileSource(`
      use :double, :dubble = Math
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('an aliased entry is checked by its remote name', () => {
    expect(() => compileSource(`
      use dubble: d = Math
      @go = {
        :result Integer = d(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('a discarded entry is checked too', () => {
    expect(() => compileSource(`
      use dubble: _, ... = Math
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('a body-form entry is checked against an inline interface', () => {
    expect(() => compileSource(`
      use Math = "./math" as { double (n: Integer) -> (result: Integer) }
      @go = {
        :inc = Math
        :result Integer = inc(n: 5)
        return :result
      }
    `)).toThrow(/'inc' is not exported by 'Math'/);
  });
});

describe('spread `(...)` — compilation', () => {
  const MATH_MANIFEST = {
    public: {
      double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      inc: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      dec: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
    },
  };

  it('`(...)` flattens all manifest ops into scope', () => {
    expect(() => compileSource(`
      use ... = Math
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
  });

  it('every spread-injected name is callable as a bare function', () => {
    expect(() => compileSource(`
      use ... = Math
      @triple = {
        :result Integer = double(n: 5)
        :result Integer = inc(n: result)
        :result Integer = dec(n: result)
        return :result
      }
    `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
  });

  it('alias before `...` binds a new local that routes to the remote op', () => {
    // Observable semantic: `D(...)` compiles (D is the local for remote `double`)
    // and `...` still supplies inc and dec. Runtime wiring verified in the
    // routing test below.
    expect(() => compileSource(`
      use double: D, ... = Math
      @go = {
        :result Integer = D(n: 5)
        :result Integer = inc(n: result)
        :result Integer = dec(n: result)
        return :result
      }
    `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
  });

  it('`name: _` discard lets `...` supply the rest of the manifest', () => {
    // `double` is consumed by `_`, so `...` skips it — inc and dec still
    // spread in. The discarded name isn't added to local scope; enforcement
    // that consumed names aren't callable relies on the general unresolved-
    // reference check, which isn't a spread-operator concern.
    expect(() => compileSource(`
      use double: _, ... = Math
      @go = {
        :result Integer = inc(n: 5)
        :result Integer = dec(n: result)
        return :result
      }
    `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
  });

  it('`(...)` without an available manifest is a compile error', () => {
    // No options.remotes for Math → the pre-existing interface check fires,
    // catching the missing manifest before spread expansion even runs.
    expect(() => compileSource(`
      use ... = Math
      @go = { :result Integer = double(n: 5); return :result }
    `)).toThrow(/Math.*has no type|spread.*Math.*manifest/i);
  });

  it('two spreads sharing a manifest op is a compile error', () => {
    const OTHER = {
      public: {
        double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
        square: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      },
    };
    expect(() => compileSource(`
      use ... = Math
      use ... = Other
      @go = { :result Integer = double(n: 5); return :result }
    `, { remotes: [
      { path: 'Math', service: MATH_MANIFEST },
      { path: 'Other', service: OTHER },
    ] })).toThrow(/collision.*double/i);
  });

  it('aliasing on one side resolves a spread-vs-spread collision', () => {
    const OTHER = {
      public: {
        double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
        square: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      },
    };
    expect(() => compileSource(`
      use ... = Math
      use double: OD, ... = Other
      @go = {
        :result Integer = double(n: 5)
        :result Integer = OD(n: result)
        :result Integer = square(n: result)
        return :result
      }
    `, { remotes: [
      { path: 'Math', service: MATH_MANIFEST },
      { path: 'Other', service: OTHER },
    ] })).not.toThrow();
  });

  it('discard on one side resolves a spread-vs-spread collision', () => {
    const OTHER = {
      public: {
        double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
        square: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      },
    };
    expect(() => compileSource(`
      use ... = Math
      use double: _, ... = Other
      @go = {
        :result Integer = double(n: 5)
        :result Integer = square(n: result)
        return :result
      }
    `, { remotes: [
      { path: 'Math', service: MATH_MANIFEST },
      { path: 'Other', service: OTHER },
    ] })).not.toThrow();
  });
});

describe('spread `(...)` — runtime routing', () => {
  it('spread-injected call routes to the service with the remote op', async () => {
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '42', op: 'spread', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: { double: { n: 5 } }, to: 'Math' }) },
      { input: { id: '1', re: { result: 10 }, ty: { result: 'Integer' } } },
      { output: expect.objectContaining({ id: '42', re: { result: 10 }, to: 'caller' }) },
    );
  });

  it('aliased spread entry routes to the original remote op', async () => {
    // `double: D` — the body calls `D(...)`, but the outbound op is still
    // `double` (the remote name), not `D` (the local binding).
    const actor = await createActor(HANDLERS, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '9', op: 'aliased', fr: 'caller' } },
      { output: expect.objectContaining({ op: { double: { n: 3 } }, to: 'Math2' }) },
    );
  });
});

// ─── Body-form DI destructure — `(...) = Name` and `:x = Name` ─────────────
//
// The body-form is the counterpart to `use ... = Name`. It adds manifest
// names to local scope without consuming the module binding — both the
// flattened names and the namespace remain callable. This mirrors Ruby's
// `include` or an explicit import-as-destructure at the call site.
//
// Validator folds body-form destructures into the dep's destructure list so
// codegen sees one unified picture: the original DestructureAssign node is
// skipped (its work already done at validate time).

describe('body-form DI destructure — <:Name> + (...) = Name', () => {
  const MATH_MANIFEST = {
    public: {
      double: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      inc: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
      dec: [{ args: [{ n: 'Integer' }], re: [{ result: 'Integer' }], writes: false }],
    },
  };

  describe('compilation', () => {
    it('`<:Name>` retains the namespace — bare DI compiles', () => {
      expect(() => compileSource(`
        use Math
        @go = { :result Integer = Math.double(n: 5); return :result }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });

    it('`(...) = Name` body destructure compiles', () => {
      expect(() => compileSource(`
        use Math
        @go = {
          (...) = Math
          :result Integer = double(n: 5)
          return :result
        }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });

    it('namespace stays accessible alongside the flattened names', () => {
      // Both `double(...)` (flattened) and `Math.double(...)` (namespace)
      // should compile — retention is the whole point of the body form.
      expect(() => compileSource(`
        use Math
        @go = {
          (...) = Math
          :result Integer = double(n: 5)
          :result Integer = Math.inc(n: result)
          return :result
        }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });

    it('specific-name body form `:double = Name` adds single local', () => {
      expect(() => compileSource(`
        use Math
        @go = {
          :double = Math
          :result Integer = double(n: 5)
          return :result
        }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });

    it('aliased body form `double: d = Name` routes d to @double', () => {
      // Lowercase alias required in body form — uppercase idents are parsed
      // as type annotations by the parser.
      expect(() => compileSource(`
        use Math
        @go = {
          double: d = Math
          :result Integer = d(n: 5)
          return :result
        }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });

    it('discard + spread in body: `(double: _, ...) = Name`', () => {
      expect(() => compileSource(`
        use Math
        @go = {
          (double: _, ...) = Math
          :result Integer = inc(n: 5)
          return :result
        }
      `, { remotes: [{ path: 'Math', service: MATH_MANIFEST }] })).not.toThrow();
    });
  });

  describe('runtime routing', () => {
    it('body spread — call routes to the service with the remote op', async () => {
      const actor = await createActor(BODY_FORM, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: '1', op: 'bodySpread', fr: 'caller' } },
        { output: expect.objectContaining({ op: { double: { n: 5 } }, to: 'Math' }) },
      );
    });

    it('body aliased — `d(...)` routes to the original @double', async () => {
      const actor = await createActor(BODY_FORM, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: '1', op: 'bodyAliased', fr: 'caller' } },
        { output: expect.objectContaining({ op: { double: { n: 7 } }, to: 'Math' }) },
      );
    });

    it('namespace still routes: `Math.double(...)` after `(...) = Math`', async () => {
      const actor = await createActor(BODY_FORM, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: '1', op: 'namespace', fr: 'caller' } },
        { output: expect.objectContaining({ op: { inc: { n: 5 } }, to: 'Math' }) },
      );
    });
  });
});

// A function of a service is a request wherever it's called, a cell's initializer included: the
// cell takes its reply's value.
describe('a function of a service, called in a cell\'s initializer', () => {
  it('is a request, and the cell holds its reply', async () => {
    const actor = await createActor(STARTING, {
      compileOptions,
      expects: [
        { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'first' } }, to: './tagged' }) },
        { output: expect.objectContaining({ op: { $new: { tag: 'second' } }, to: './tagged' }) },
        { output: { id: '4', op: { double: 2 }, ty: 'Integer', to: 'Doubler' } },
        { input: { id: '1', re: '#<./thing:1>', 'ty': './thing', fr: './thing' } },
        { input: { id: '2', re: '#<Tagged/A>', 'ty': './tagged', fr: './tagged' } },
        { input: { id: '3', re: '#<Tagged/B>', 'ty': './tagged', fr: './tagged' } },
        { input: { id: '4', re: 4, ty: 'Integer' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: 'a', test: { get: '~r' }, fr: 't' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 't' } },
    );
  });
});
