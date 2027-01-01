import { compileTree } from '../helpers.js';

describe('explicit form — class arg validation', () => {
  it('rejects wrong class arg type', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: "not-an-int")

      @go. = { t.ping... }
    `)).toThrow(/expected Integer, got Text/);
  });

  it('rejects extra class args', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: 5, b: 99)

      @go. = { t.ping... }
    `)).toThrow(/don't match|unexpected/i);
  });

  it('rejects missing class args', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer, b: Text) -> *{ ping. () => . }

      t = Thing(a: 5)

      @go. = { t.ping... }
    `)).toThrow(/don't match|missing/i);
  });

  it('checks a positional class arg by its place', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (Integer, Text) -> *{ get () -> (value: Integer) }

      @go = { ...Thing(1, 2).get() }
    `)).toThrow("'Thing()' constructor arg 2: expected Text, got Integer");
  });

  it('checks a class arg by the type of the name given', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (Integer) -> *{ get () -> (value: Integer) }

      @go = (s Text) -> { ...Thing(s).get() }
    `)).toThrow("'Thing()' constructor arg 1: expected Integer, got Text");
  });

  it('takes a named positional entry by its place or its name', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (seed Integer) -> *{ get () -> (value: Integer) }

      @go = { ...Thing("x").get() }
    `)).toThrow("'Thing()' constructor arg 'seed': expected Integer, got Text");
    expect(() => compileTree(`
      use Thing = "./thing" as (seed Integer) -> *{ get () -> (value: Integer) }

      @go = { ...Thing(seed: "x").get() }
    `)).toThrow("'Thing()' constructor arg 'seed': expected Integer, got Text");
  });

  it('checks a coercion\'s positional class arg', () => {
    expect(() => compileTree(`
      use Raw = "./thing"
      T = Raw as (Integer) -> *{ get () -> (value: Integer) }

      @go = { ...T("x").get() }
    `)).toThrow("'T()' constructor arg 1: expected Integer, got Text");
  });

  it('checks a call of a param typed by a profile', () => {
    expect(() => compileTree(`
      make = (k (Integer) -> *{ x () -> (Integer) }) -> {
        n = k("x")
        x Integer = n.x()
        return x
      }
      @go = { 1 }
    `)).toThrow("'k()' constructor arg 1: expected Integer, got Text");
  });

  it('takes a public class as a bare profile entry', () => {
    expect(() => compileTree(`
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

  it('checks a call of a class constructor\'s param typed by a profile', () => {
    expect(() => compileTree(`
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
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      use Thing = "./thing" as { ping. () => . }

      t = Thing()

      @go. = { t.ping... }
    `)).toThrow(/no constructor signature/);
    // (error message preserved verbatim from compiler output)
  });
});

describe('explicit form — method call validation', () => {
  it('rejects undefined method on inline interface', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ ping. () => . }

      t = Thing(a: 5)

      @go. = { t.missing() }
    `)).toThrow(/has no function 'missing'/);
  });

  it('rejects wrong arg type at method call site', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ call. (msg: Text) => . }

      t = Thing(a: 5)

      @go. = { n Integer = 42; t.call(msg: n)... }
    `)).toThrow(/expected Text, got Integer/);
  });

  it('rejects returning silent method call', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ fire. () => . }

      t = Thing(a: 5)

      @go = () -> t.fire.()
    `)).toThrow(/silent/);
  });
});

describe('constructor block — calls are checked as in a handler body', () => {
  const GREETER_MANIFEST = { public: { greet: ['=f', { args: { name: 'Text' }, re: 'Text', writes: false }] } };

  const remotes = [{ path: './greeter', service: GREETER_MANIFEST }];

  it('a call the manifest lacks → compile error', () => {
    expect(() => compileTree(`
      use Greeter = "./greeter"
      x = Greeter.gret(name: "a")
    `, { remotes })).toThrow(/'Greeter' has no function 'gret'/);
  });

  it('a bare call statement the manifest lacks → compile error', () => {
    expect(() => compileTree(`
      use Greeter = "./greeter"
      Greeter.gret(name: "a")
    `, { remotes })).toThrow(/'Greeter' has no function 'gret'/);
  });

  it('a wrong arg type → compile error', () => {
    expect(() => compileTree(`
      use Greeter = "./greeter"
      x = Greeter.greet(name: 5)
    `, { remotes })).toThrow(/named arg 'name': expected Text, got Integer/);
  });

  it('a method a local class lacks → compile error', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      t = T(1)
      y = t.zz()
    `)).toThrow(/'T' has no method 'zz'/);
  });
});

describe('an unclaimed dependency — requires a document', () => {
  it('throws without options.remotes', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      @go = () -> 1
    `)).toThrow("'./thing' (bound as 'Thing') has no type — declare its interface with 'use … as { … }', or supply its document via options.remotes");
  });

  it('with construction, throws without options.remotes', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      t = Thing(a: 5)

      @go. = { t.ping... }
    `)).toThrow(/has no type/);
  });
});

// A type written by a dependency's name (\`Foo::Bar\`) names one brought in by \`use\`.
describe('a type by a name no use binds', () => {
  it('is refused', () => {
    expect(() => compileTree(`
      x Foo::Bar = 1
    `)).toThrow("'Foo' in 'Foo::Bar' isn't a 'use' name");
  });
});

describe('an unclaimed dependency — document from options.remotes', () => {
  const ctorManifest = {
    public: { $new: ['=f', { args: { a: 'Integer' }, re: ['&', ':'], writes: false }] },
    instance: {
      public: { 'ping.': ['=f', { writes: true }], get: ['=f', { re: { value: 'Integer' }, writes: false }] },
    },
  };

  it('validates constructor args against the document', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      t = Thing(a: "not-an-int")

      @go. = { t.ping... }
    `, { remotes: [{ path: './thing', service: ctorManifest }] })).toThrow(/expected Integer, got Text/);
  });

  it('validates method calls against the document', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      t = Thing(a: 5)

      @go. = { t.missing() }
    `, { remotes: [{ path: './thing', service: ctorManifest }] })).toThrow(/has no function 'missing'/);
  });
});

describe('coercion to typed class — compilation', () => {
  it('coercion validates class args', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }

      thing = Coerced(a: "not-an-int")

      @go. = { thing.get() }
    `)).toThrow(/expected Integer, got Text/);
  });

  it('coercion validates method calls', () => {
    expect(() => compileTree(`
      use Thing = "./thing"

      Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }

      thing = Coerced(a: 5)

      @go. = { thing.missing() }
    `)).toThrow(/has no function 'missing'/);
  });
});

describe('destructure entries — must be exported by the manifest', () => {
  const MATH_MANIFEST = {
    public: {
      double: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
      inc: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
    },
  };

  const remotes = [{ path: 'Math', service: MATH_MANIFEST }];

  it('an op the manifest lacks → compile error names it and the dependency', () => {
    expect(() => compileTree(`
      use Math::dubble
      @go = {
        :result Integer = dubble(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math' \(available: double, inc\)/);
  });

  it('an unused misspelled entry is still an error', () => {
    expect(() => compileTree(`
      use :double, :dubble = Math
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('an aliased entry is checked by its remote name', () => {
    expect(() => compileTree(`
      use dubble: d = Math
      @go = {
        :result Integer = d(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('a discarded entry is checked too', () => {
    expect(() => compileTree(`
      use dubble: _, ... = Math
      @go = {
        :result Integer = double(n: 5)
        return :result
      }
    `, { remotes })).toThrow(/'dubble' is not exported by 'Math'/);
  });

  it('a body-form entry is checked against an inline interface', () => {
    expect(() => compileTree(`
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
      double: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
      inc: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
      dec: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
    },
  };

  it('`(...)` without an available manifest is a compile error', () => {
    // No options.remotes for Math → the pre-existing interface check fires,
    // catching the missing manifest before spread expansion even runs.
    expect(() => compileTree(`
      use ... = Math
      @go = { :result Integer = double(n: 5); return :result }
    `)).toThrow(/Math.*has no type|spread.*Math.*manifest/i);
  });

  it('two spreads sharing a manifest op is a compile error', () => {
    const OTHER = {
      public: {
        double: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
        square: ['=f', { args: { n: 'Integer' }, re: { result: 'Integer' }, writes: false }],
      },
    };
    expect(() => compileTree(`
      use ... = Math
      use ... = Other
      @go = { :result Integer = double(n: 5); return :result }
    `, { remotes: [
      { path: 'Math', service: MATH_MANIFEST },
      { path: 'Other', service: OTHER },
    ] })).toThrow(/collision.*double/i);
  });
});
