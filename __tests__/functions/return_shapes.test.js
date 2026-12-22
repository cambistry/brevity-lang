import { compileSource, compileActor, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';
import { extract } from '../../index.js';
import { documentShape } from '../../src/service_doc.js';

// A function's return paths can differ. Its doc shows them all, and a caller's annotation
// has to hold for every one.

describe('generated docs', () => {
  it('merges paths with the same slots', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: [['%or', 'Integer', 'Text']], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return 2
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: ['Integer'], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return n: 1 }
        return n: "x"
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: [{ n: ['%or', 'Integer', 'Text'] }], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1, n: 2 }
        return "x", n: "y"
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: [['%or', 'Integer', 'Text'], { n: ['%or', 'Integer', 'Text'] }], writes: false }]);
  });

  it('merges a union it finds, without repeating a member', () => {
    expect(extract(`
      @f = (b Boolean, x Integer | Text) -> {
        if b { return x }
        return 1
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean', ['%or', 'Integer', 'Text']], re: [['%or', 'Integer', 'Text']], writes: false }]);
  });

  it('alternates paths with different slots', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return a: 1, c: 2 }
        return 3, n: "x"
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: ['%or', [{ a: 'Integer', c: 'Integer' }], ['Integer', { n: 'Text' }]], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1, 2 }
        return 3
      }
    `).interface.service.public.f).toEqual([{ args: ['Boolean'], re: ['%or', ['Integer', 'Integer'], 'Integer'], writes: false }]);
  });

  it('keeps self last', () => {
    expect(extract(`
      @a *Integer = 0
      @f! = (b Boolean, c Boolean) -> {
        @a <- 1
        if b { return 1 }
        if c { return "x" }
        return self
      }
    `).interface.service.public['f!'])
      .toEqual([{ args: ['Boolean', 'Boolean'], re: ['%or', ['%or', 'Integer', 'Text'], ':*'], writes: true }]);
    expect(extract(`
      @a *Integer = 0
      @f! = (b Boolean, c Boolean) -> {
        @a <- 1
        if b { return self }
        if c { return p: 1 }
        return 2
      }
    `).interface.service.public['f!'])
      .toEqual([{ args: ['Boolean', 'Boolean'], re: ['%or', [{ p: 'Integer' }], 'Integer', ':*'], writes: true }]);
  });

  it('a path it can\'t infer widens to Anything, positionally', () => {
    const source = `
      @g = (b Boolean) -> {
        x = other(b)
        if b { return x }
        return 3
      }
      other = (b Anything) -> { return b }
    `;
    expect(extract(source).interface.service.public.g).toEqual([{ args: ['Boolean'], re: ['Anything'], writes: false }]);
  });

  it("a braced body's tail value is its reply", () => {
    expect(extract(`
      @f = (s Text) -> {
        d Text | null = s
        d != null
      }
    `).interface.service.public.f).toEqual([{ args: ['Text'], re: ['Boolean'], writes: false }]);
  });

  it('so another file can use it', () => {
    const service = extract(`
      @f = (s Text) -> {
        d Text | null = s
        d != null
      }
    `).interface.service;
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Boolean = Svc.f("a")
        return x
      }
    `, { remotes: [{ path: './s', service }] })).not.toThrow();
  });
});

describe('reading a doc', () => {
  it('states every shape', () => {
    const { f, g } = documentShape({ public: {
      f: [{ re: ['%or', 'Integer', [{ a: 'Text' }]], writes: false }],
      g: [{ re: ['%or', 'Integer', 'Text', ':*'], writes: true }],
    } });
    expect(f[0].returnAlternatives).toEqual([
      [expect.objectContaining({ typeEnc: 'Integer', positional: true })],
      [expect.objectContaining({ name: 'a', typeEnc: 'Text' })],
    ]);
    expect(f[0].returns).toEqual(f[0].returnAlternatives[0]);
    expect(g[0].returnsSelf).toBe(true);
    expect(g[0].returnAlternatives).toHaveLength(2);
  });

  it('a function type can state them too', () => {
    expect(() => compileSource(`
      run = (f: () -> (Integer) | (Text)) -> {
        return 1
      }
      @go = { return 1 }
    `)).not.toThrow();
  });

  it('round-trips a generated doc', () => {
    const service = extract(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return 2
      }
    `).interface.service;
    expect(documentShape(service).f[0].returnAlternatives).toHaveLength(2);
  });

});

describe('a caller\'s annotation', () => {
  it('has to cover every path', () => {
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        x Integer = @f(true)
        return x
      }
    `)).toThrow(/Cannot bind 'x Integer' to '@f\(\)' — it can return Integer \| Text.*'x Integer \| Text'.*as Integer/);
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        x Integer | Text = @f(true)
        return x
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        x Anything = @f(true)
        return x
      }
    `)).not.toThrow();
  });

  it('accepts a coercion', () => {
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        x Integer = @f(true) as Integer
        return x
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        y = @f(true) as Integer
        return y
      }
    `)).not.toThrow();
  });

  it('catches a single shape that doesn\'t match', () => {
    expect(() => compileSource(`
      @f = { return "x" }
      @g = {
        t Integer = @f()
        return t
      }
    `)).toThrow(/'t Integer' to '@f\(\)' — it can return Text/);
    expect(() => compileSource(`
      @f = { return 1 }
      @g = {
        t Integer = @f()
        return t
      }
    `)).not.toThrow();
  });

  it('checks a class\'s method', () => {
    expect(() => compileSource(`
      C = () -> *{
        @f = (b Boolean) -> {
          if b { return 1 }
          return "x"
        }
      }
      @g = {
        c = C()
        x Integer = c.f(true)
        return x
      }
    `)).toThrow(/'c\.f\(\)' — it can return Integer \| Text/);
    expect(() => compileSource(`
      C = () -> *{
        @f = (b Boolean) -> {
          if b { return 1 }
          return "x"
        }
      }
      @g = {
        c = C()
        x Integer | Text = c.f(true)
        return x
      }
    `)).not.toThrow();
  });

  it('checks a doc', () => {
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Text = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: [{ re: ['Integer'], writes: false }] } } }] })).toThrow(/'x Text' to 'Svc\.f\(\)' — it can return Integer/);
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: [{ re: [['%or', 'Integer', 'Text']], writes: false }] } } }] })).toThrow(/it can return Integer \| Text/);
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: [{ re: ['%or', 'Integer', 'Text'], writes: false }] } } }] })).toThrow(/it can return Integer \| Text/);
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer | Text = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: [{ re: ['%or', 'Integer', 'Text'], writes: false }] } } }] })).not.toThrow();
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: [{ re: ['Anything'], writes: false }] } } }] })).not.toThrow();
  });

  it('a destructured key has to be in every shape', () => {
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return a: 2, c: "x"
      }
      @g = {
        :c Text = @f(true)
        return :c
      }
    `)).toThrow(/'c' from '@f\(\)' — only some of its paths return it/);
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return a: 2, c: "x"
      }
      @g = {
        :a Integer = @f(true)
        return :a
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return a: 2, c: "x"
      }
      @g = {
        :a Text = @f(true)
        return :a
      }
    `)).toThrow(/'a Text' to '@f\(\)' — it can return Integer/);
  });

  it('nothing binds to a path that returns only names', () => {
    expect(() => compileSource(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return 2
      }
      @g = {
        x Integer = @f(true)
        return x
      }
    `)).toThrow(/one of its paths returns only named fields \(a\)/);
  });

  it('nothing binds to a path that returns self', () => {
    expect(() => compileSource(`
      @a *Integer = 0
      @f! = (b Boolean) -> {
        @a <- 1
        if b { return 1 }
        return self
      }
      @g! = {
        x Integer = @f!(true)
        return x
      }
    `)).toThrow(/some of its paths return self/);
  });

  it('a writer that only returns self, bound to a typed name', () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      @h! = {
        v Integer = bump!(1)
        return v
      }
    `)).toThrow("Cannot bind 'v Integer' to 'bump!()' — it returns self, not a value");
  });

  it('one bound to an Actor takes it', () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      @h! = {
        v Actor = bump!(1)
        return 1
      }
    `)).not.toThrow();
  });

  it('checks a function with params', () => {
    expect(() => compileSource(`
      h = (b Boolean) -> { return "a" }
      @g = {
        x Integer = h(true)
        return x
      }
    `)).toThrow(/'x Integer' to 'h\(\)' — it can return Text/);
  });
});

describe('a caller\'s annotation on a value that isn\'t a call', () => {
  it('checks a name', () => {
    expect(() => compileSource(`
      @g = (y Text) -> {
        x Integer = y
        return x
      }
    `)).toThrow(/Cannot bind 'x Integer' to 'y', which is Text.*'x Integer = y as Integer'/);
    expect(() => compileSource(`
      n *Text = "a"
      @g = {
        x Integer = n
        return x
      }
    `)).toThrow(/'x Integer' to 'n', which is Text/);
    expect(() => compileSource(`
      @g = {
        m = "s"
        x Integer = m
        return x
      }
    `)).toThrow(/'x Integer' to 'm', which is Text/);
    expect(() => compileSource(`
      @g = (y Integer) -> {
        x Integer | Text = y
        return x
      }
    `)).not.toThrow();
  });

  it('checks a literal', () => {
    expect(() => compileSource(`
      @g = {
        x Integer = "a"
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Text/);
    expect(() => compileSource(`
      @g = {
        x Integer = true
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Boolean/);
  });

  it('a literal takes the form its annotation asks for', () => {
    expect(() => compileSource(`
      @g = {
        b Blob = "hi"
        d Decimal = 0
        e Float = 1 + 2
        return 1
      }
    `)).not.toThrow();
  });

  it('a union name may have been narrowed, so one member that fits is enough', () => {
    expect(() => compileSource(`
      @g = (y Integer | null) -> {
        if y == null { return 0 }
        x Integer = y
        return x
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @g = (y Integer | null) -> {
        x Integer = y ?? 0
        return x
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @g = (y Text | null) -> {
        x Integer = y
        return x
      }
    `)).toThrow(/'x Integer' to 'y', which can be Text \| null/);
  });

  it('leaves an actor to its `as` at run time', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      @g = {
        t = T(1)
        n Integer = t
        return 1
      }
    `)).not.toThrow();
  });

  it('checks a call inside an expression', () => {
    expect(() => compileSource(`
      f = { return 1 }
      @g = {
        x Text = f() + 1
        return x
      }
    `)).toThrow(/'x Text' to a value that is Integer/);
    expect(() => compileSource(`
      f = { return 1 }
      @g = {
        x Integer = f() < 3
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Boolean/);
    expect(() => compileSource(`
      f = { return 1 }
      @g = {
        x Integer = f() + 1
        return x
      }
    `)).not.toThrow();
  });

  it('a pair with no rule is refused, a call in it as a literal is', () => {
    expect(() => compileSource(`
      f = { return "a" }
      @g = {
        x Integer = f() + 1
        return x
      }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Text and an Integer");
  });
});

describe('a caller\'s annotation on an overload', () => {
  it('holds for the clause the args select', () => {
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = {
        x Integer = pick(1)
        return x
      }
    `)).toThrow(/'x Integer' to 'pick\(\)' — it can return Text/);
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = (v Text) -> {
        x Integer = pick(v)
        return x
      }
    `)).not.toThrow();
  });

  it('holds for every clause when the args can\'t decide', () => {
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = (v Integer | Text) -> {
        x Integer = pick(v)
        return x
      }
    `)).toThrow(/it can return Text \| Integer/);
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = (v Integer | Text) -> {
        x Integer | Text = pick(v)
        return x
      }
    `)).not.toThrow();
  });

  it('an earlier clause that takes anything wins', () => {
    expect(() => compileSource(`
      pick = (n Anything) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = {
        x Integer = pick("q")
        return x
      }
    `)).toThrow(/it can return Text/);
  });

  it('selects by arity', () => {
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (a Integer, b Integer) -> { return 1 }
      @g = {
        x Integer = pick(1, 2)
        return x
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      pick = (n Integer) -> { return "a" }
      pick << (a Integer, b Integer) -> { return 1 }
      @g = {
        x Text = pick(1, 2)
        return x
      }
    `)).toThrow(/'x Text' to 'pick\(\)' — it can return Integer/);
  });

  it('checks a public handler', () => {
    expect(() => compileSource(`
      @pick = (n Integer) -> { return "a" }
      @pick << (n Text) -> { return 1 }
      @g = {
        x Integer = @pick(1)
        return x
      }
    `)).toThrow(/'x Integer' to '@pick\(\)' — it can return Text/);
  });

  it('checks a doc', () => {
    const docs = { remotes: [{ path: './s', service: {
      public: {
        f: [
          { args: ['Integer'], re: ['Text'], writes: false },
          { args: ['Text'], re: ['Integer'], writes: false },
        ],
      },
    } }] };
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f(1)
        return x
      }
    `, docs)).toThrow(/'x Integer' to 'Svc\.f\(\)' — it can return Text/);
    expect(() => compileSource(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f("a")
        return x
      }
    `, docs)).not.toThrow();
  });
});

describe('a dependency instance held in a handler\'s local', () => {
  it('checks its members', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (Text) }
      @g = {
        t = Thing(a: 5)
        t.nope()
        return 1
      }
    `)).toThrow(/'Thing' has no function 'nope'/);
  });

  it('checks a caller\'s annotation', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (Text) }
      @g = {
        t = Thing(a: 5)
        x Integer = t.get()
        return x
      }
    `)).toThrow(/'x Integer' to 't\.get\(\)' — it can return Text/);
  });

  it('can be annotated with its own class', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (Text) }
      @g = {
        t Thing = Thing(a: 5)
        x Text = t.get()
        return x
      }
    `)).not.toThrow();
  });
});

// The runtime cases, one handler each, but a remote's, which takes its doc as an option.
const script = String.raw`
  use Svc = "./svc" as {
    count () => (Integer)
  }

  @f = (b Boolean) -> {
    if b { return 1 }
    return "x"
  }
  @union = (b Boolean) -> {
    x Integer | Text = @f(b)
    return x
  }

  \ A reply's tag
  @positional = (b Boolean) -> {
    if b { return "x" }
    return 9
  }
  @named = (b Boolean) -> {
    if b { return n: "x" }
    return n: 9
  }
  @elseBranch = (b Boolean) -> {
    if b { return "x" } else { return 9 }
  }
  @nested = (b Boolean) -> {
    if b {
      if b { return "x" }
    }
    return 9
  }
  @inLoop = (b Boolean) -> {
    n *Integer = 0
    repeat while n < 1 {
      if b { return "x" }
      n <- n + 1
    }
    return 9
  }
  @fromParam = (b Boolean, t Text, i Integer) -> {
    if b { return t }
    return i
  }
  @Box = () -> *{
    @positional = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
    @named = (b Boolean) -> {
      if b { return n: "x" }
      return n: 9
    }
    @elseBranch = (b Boolean) -> {
      if b { return "x" } else { return 9 }
    }
    @nested = (b Boolean) -> {
      if b {
        if b { return "x" }
      }
      return 9
    }
    @inLoop = (b Boolean) -> {
      n *Integer = 0
      repeat while n < 1 {
        if b { return "x" }
        n <- n + 1
      }
      return 9
    }
    @fromParam = (b Boolean, t Text, i Integer) -> {
      if b { return t }
      return i
    }
  }

  \ An unannotated bind of a call
  @seed = { return 9 }
  e = @seed()

  CallC = () -> *{
    k = @four()
    @four = { return 4 }
    @get = { return k }
    @double = (i Integer) -> { return i * 2 }
  }

  @later = {
    y = @local()
    return y
  }
  @local = {
    x = @seed()
    return x
  }
  @method = {
    c = CallC()
    v = c.get()
    w = c.double(3)
    return v, w
  }
  @remote! = {
    n = Svc.count()
    return n
  }

  \ An unannotated bind of a computed value
  @sizes = () -> {
    a = Text.size("ab")
    b = List.size([1, 2, 3])
    return a, b
  }
  @arith = (k Integer) -> {
    n = k * 2 + 1
    big = k > 2
    return n, big
  }
  @choice = (ok Boolean) -> {
    n = if (ok) 1 else 2
    return n
  }
  @text = (k Integer) -> {
    t = "k=#{k}"
    return t
  }

  \ A value in a tail branch
  @mixed = (b Boolean) -> {
    if (b) { "x" } else { 9 }
  }
  @same = (b Boolean) -> {
    if (b) { 1 } else { 2 }
  }
  @chain = (n Integer) -> {
    if (n > 10) { "big" } else if (n > 5) { 7 } else { "small" }
  }
  @tailNested = (a Boolean, b Boolean) -> {
    if (a) { if (b) { 1 } else { 2 } } else { "no" }
  }
  @withReturn = (n Integer) -> {
    if (n > 10) { return "early" } else { n * 2 }
  }
  TailC = () -> *{
    @m = (b Boolean) -> {
      if (b) { "x" } else { 9 }
    }
  }
  @tailInClass = (b Boolean) -> {
    c = TailC()
    return c.m(b)
  }

  \ A tail value after a guard
  nine = () -> 9
  @one = (b Boolean) -> {
    if (b) return "x"
    9
  }
  @two = (n Integer) -> {
    if (n > 10) return "big"
    if (n > 5) return "mid"
    n * 2
  }
  @call = (b Boolean) -> {
    if (b) return "x"
    nine()
  }
  GuardC = () -> *{
    @m = (b Boolean) -> {
      if (b) return "x"
      9
    }
  }
  @guardInClass = (b Boolean) -> {
    c = GuardC()
    return c.m(b)
  }

  \ An unannotated bind of a call on an actor
  ActorB = () -> *{
    @get = () -> 1
    @named = () -> v: 1
  }
  @onActorPositional = {
    b = ActorB()
    r = b.get()
    return :r
  }
`;

describe('at runtime', () => {
  // Two remotes, each with its doc.
  const remote = `
    use Svc = "./s"
    use Tvc = "./t"
    @go = {
      x Integer = Svc.f()
      return x + 1
    }
    @goUnion = {
      x Integer | Text = Tvc.f()
      return x
    }
  `;

  it('each path returns its own value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { f: true }, 'ty': 'Boolean', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 1 }) },
      { input: { id: '2', op: { f: false }, 'ty': 'Boolean', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: 'x' }) },
    );
  });

  it('a union annotation holds either', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { union: true }, 'ty': 'Boolean', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: 1 }) },
      { input: { id: '2', op: { union: false }, 'ty': 'Boolean', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: 'x' }) },
    );
  });

  it('a typed bind waits for a service\'s reply', async () => {
    const actor = await createActor(remote, { compileOptions: { remotes: [
      { path: './s', service: { public: { f: [{ re: ['Integer'], writes: false }] } } },
      { path: './t', service: { public: { f: [{ re: ['%or', 'Integer', 'Text'], writes: false }] } } },
    ] } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'go', fr: 'c' } },
      { output: expect.objectContaining({ op: 'f', to: './s' }) },
      { input: { id: '1', re: 4, 'ty': 'Integer', fr: 'Svc' } },
      { output: expect.objectContaining({ id: 'x', re: 5 }) },
    );
  });

  it('a remote\'s shapes reach the caller', async () => {
    const actor = await createActor(remote, { compileOptions: { remotes: [
      { path: './s', service: { public: { f: [{ re: ['Integer'], writes: false }] } } },
      { path: './t', service: { public: { f: [{ re: ['%or', 'Integer', 'Text'], writes: false }] } } },
    ] } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'goUnion', fr: 'c' } },
      { output: expect.objectContaining({ op: 'f', to: './t' }) },
      { input: { id: '1', re: 'y', 'ty': 'Text', fr: 'Tvc' } },
      { output: expect.objectContaining({ id: 'x', re: 'y' }) },
    );
  });
});

describe('a reply\'s tag', () => {
  describe('positional', () => {
    it('tags each path in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { positional: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: 'x', 'ty': 'Text', to: 'c' } },
        { input: { id: '2', op: { positional: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '2', re: 9, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('tags each path in a class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { positional: true }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: 'x', 'ty': 'Text', to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { positional: false }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '3', re: 9, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
      );
    });
  });

  describe('named', () => {
    it('tags each path in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { named: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: { n: 'x' }, 'ty': { n: 'Text' }, to: 'c' } },
        { input: { id: '2', op: { named: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '2', re: { n: 9 }, 'ty': { n: 'Integer' }, to: 'c' } },
      );
    });
    it('tags each path in a class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { named: true }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: { n: 'x' }, 'ty': { n: 'Text' }, to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { named: false }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '3', re: { n: 9 }, 'ty': { n: 'Integer' }, to: 'c', fr: ':Box:1' } },
      );
    });
  });

  describe('elseBranch', () => {
    it('tags each path in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { elseBranch: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: 'x', 'ty': 'Text', to: 'c' } },
        { input: { id: '2', op: { elseBranch: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '2', re: 9, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('tags each path in a class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { elseBranch: true }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: 'x', 'ty': 'Text', to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { elseBranch: false }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '3', re: 9, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
      );
    });
  });

  describe('nested', () => {
    it('tags each path in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { nested: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: 'x', 'ty': 'Text', to: 'c' } },
        { input: { id: '2', op: { nested: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '2', re: 9, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('tags each path in a class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { nested: true }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: 'x', 'ty': 'Text', to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { nested: false }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '3', re: 9, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
      );
    });
  });

  describe('inLoop', () => {
    it('tags each path in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { inLoop: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: 'x', 'ty': 'Text', to: 'c' } },
        { input: { id: '2', op: { inLoop: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '2', re: 9, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('tags each path in a class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { inLoop: true }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: 'x', 'ty': 'Text', to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { inLoop: false }, 'ty': 'Boolean', to: ':Box:1', fr: 'c' } },
        { output: { id: '3', re: 9, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
      );
    });
  });

  it('tags a path by the type of the param it returns', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '2', op: { fromParam: [true, 'x', 9] }, 'ty': ['Boolean', 'Text', 'Integer'], to: ':Box:1', fr: 'c' } },
      { output: { id: '2', re: 'x', 'ty': 'Text', to: 'c', fr: ':Box:1' } },
      { input: { id: '3', op: { fromParam: [false, 'x', 9] }, 'ty': ['Boolean', 'Text', 'Integer'], to: ':Box:1', fr: 'c' } },
      { output: { id: '3', re: 9, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
    );
  });
});

// A bind with no annotation takes its callee's return type when the callee has just
// one, as if annotated with it, so a reply carrying the name is tagged with it.
describe('an unannotated bind of a call', () => {
  it('takes an own function\'s, in a handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', re: 9, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('takes one a bind gave its callee', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'later', fr: 'c' } },
      { output: { id: '1', re: 9, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('takes an own function\'s, in a constructor block', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~e' }, fr: 't' } },
      { output: { id: '1', re: 9, 'ty': 'Integer', to: 't' } },
    );
  });

  it('takes a class method\'s, and one from the class\'s constructor block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'method', fr: 'c' } },
      { output: { id: '1', re: [4, 6], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  // The call goes out under an id that varies by target, so the reply takes the id
  // the call went out with.
  it('takes a doc entry\'s', async () => {
    const actor = await (await compileActor(script)).spawn();
    await actor.sendAsync({ id: '1', op: 'remote!', fr: 'c' });
    const call = actor.posts.find(p => p.op === 'count');
    await actor.sendAsync({ id: call.id, re: 5, 'ty': 'Integer', fr: 'Svc' });
    expect(actor.posts.filter(p => p.to === 'c')).toEqual([{ id: '1', re: 5, 'ty': 'Integer', to: 'c' }]);
  });
});

// An unannotated bind of a value the checker can type takes that type, as one of a
// call does: arithmetic, a comparison, interpolated text, a core function, and an
// `if` whose branches agree.
describe('an unannotated bind of a computed value', () => {
  it('a core function\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sizes', fr: 'c' } },
      { output: { id: '1', re: [2, 3], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('arithmetic and a comparison', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { arith: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [9, true], ty: ['Integer', 'Boolean'], to: 'c' } },
    );
  });

  it('an if whose branches agree, and interpolated text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { choice: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { text: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'k=3', ty: 'Text', to: 'c' } },
    );
  });
});

// A function that ends in an `if` replies with the value its path ends in, each as
// its own type, in a file and in a class, through `else if` chains and nested `if`s,
// and beside a branch that returns.
describe('a value in a tail branch', () => {
  it('branches of different types', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixed: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { mixed: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('branches of the same type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { same: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('an else if chain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { chain: 20 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'big', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { chain: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { chain: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'small', ty: 'Text', to: 'c' } },
    );
  });

  it('a nested if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tailNested: [true, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { tailNested: [false, true] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: 'no', ty: 'Text', to: 'c' } },
    );
  });

  it('beside a branch that returns', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { withReturn: 20 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'early', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { withReturn: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  // The file forwards the class's reply, whose type is the value's, Text or Integer: untagged
  // (a-forwarded-reply-of-a-union-is-tagged-by-its-value).
  it('in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tailInClass: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { tailInClass: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});

// A value after a guard (`if (c) return v`) is the reply on the path past it, as
// its own type; the guard's path replies with its own value and type.
describe('a tail value after a guard', () => {
  it('one guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { one: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { one: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('several guards', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { two: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'mid', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { two: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  // A call's reply takes the type of the function's one return.
  it('a call as the tail value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { call: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guardInClass: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { guardInClass: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
    );
  });
});

// An unannotated bind of a call on an actor takes the reply's sole positional; one of a reply
// with none is refused.
describe('an unannotated bind of a call on an actor', () => {
  it('takes the sole positional', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onActorPositional', fr: 'c' } },
      { output: { id: '1', re: { r: 1 }, ty: { r: 'Integer' }, to: 'c' } },
    );
  });

  it('is refused on a named reply', () => {
    expect(() => compileSource(`
      ActorB = () -> *{
        @named = () -> v: 1
      }
      @onActorNamed = {
        b = ActorB()
        r = b.named()
        return :r
      }
    `)).toThrow("'r' needs a type: nothing gives its value one. Write it: 'r T = …'");
  });
});
