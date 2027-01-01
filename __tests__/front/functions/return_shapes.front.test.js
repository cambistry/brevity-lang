import { compileTree } from '../helpers.js';

describe('a caller\'s annotation', () => {
  it('has to cover every path', () => {
    expect(() => compileTree(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @g = {
        x Integer = @f(true)
        return x
      }
    `)).toThrow(/Cannot bind 'x Integer' to '@f\(\)' — it can return Integer \| Text.*'x Integer \| Text'.*as Integer/);
  });

  it('catches a single shape that doesn\'t match', () => {
    expect(() => compileTree(`
      @f = { return "x" }
      @g = {
        t Integer = @f()
        return t
      }
    `)).toThrow(/'t Integer' to '@f\(\)' — it can return Text/);
  });

  it('checks a class\'s method', () => {
    expect(() => compileTree(`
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
  });

  it('checks a doc', () => {
    expect(() => compileTree(`
      use Svc = "./s"
      @g = {
        x Text = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: ['=f', { re: 'Integer', writes: false }] } } }] })).toThrow(/'x Text' to 'Svc\.f\(\)' — it can return Integer/);
    expect(() => compileTree(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: ['=f', { re: ['=or', 'Integer', 'Text'], writes: false }] } } }] })).toThrow(/it can return Integer \| Text/);
    expect(() => compileTree(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f()
        return x
      }
    `, { remotes: [{ path: './s', service: { public: { f: ['=f', { re: ['=or', 'Integer', 'Text'], writes: false }] } } }] })).toThrow(/it can return Integer \| Text/);
  });

  it('a destructured key has to be in every shape', () => {
    expect(() => compileTree(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return a: 2, c: "x"
      }
      @g = {
        :c Text = @f(true)
        return :c
      }
    `)).toThrow(/'c' from '@f\(\)' — only some of its paths return it/);
    expect(() => compileTree(`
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
    expect(() => compileTree(`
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
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      @h! = {
        v Integer = bump!(1)
        return v
      }
    `)).toThrow("Cannot bind 'v Integer' to 'bump!()' — it returns self, not a value");
  });

  it('checks a function with params', () => {
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      @g = (y Text) -> {
        x Integer = y
        return x
      }
    `)).toThrow(/Cannot bind 'x Integer' to 'y', which is Text.*'x Integer = y as Integer'/);
    expect(() => compileTree(`
      n *Text = "a"
      @g = {
        x Integer = n
        return x
      }
    `)).toThrow(/'x Integer' to 'n', which is Text/);
    expect(() => compileTree(`
      @g = {
        m = "s"
        x Integer = m
        return x
      }
    `)).toThrow(/'x Integer' to 'm', which is Text/);
  });

  it('checks a literal', () => {
    expect(() => compileTree(`
      @g = {
        x Integer = "a"
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Text/);
    expect(() => compileTree(`
      @g = {
        x Integer = true
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Boolean/);
  });

  it('a union name may have been narrowed, so one member that fits is enough', () => {
    expect(() => compileTree(`
      @g = (y Text | null) -> {
        x Integer = y
        return x
      }
    `)).toThrow(/'x Integer' to 'y', which can be Text \| null/);
  });

  it('checks a call inside an expression', () => {
    expect(() => compileTree(`
      f = { return 1 }
      @g = {
        x Text = f() + 1
        return x
      }
    `)).toThrow(/'x Text' to a value that is Integer/);
    expect(() => compileTree(`
      f = { return 1 }
      @g = {
        x Integer = f() < 3
        return x
      }
    `)).toThrow(/'x Integer' to a value that is Boolean/);
  });

  it('a pair with no rule is refused, a call in it as a literal is', () => {
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = {
        x Integer = pick(1)
        return x
      }
    `)).toThrow(/'x Integer' to 'pick\(\)' — it can return Text/);
  });

  it('holds for every clause when the args can\'t decide', () => {
    expect(() => compileTree(`
      pick = (n Integer) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = (v Integer | Text) -> {
        x Integer = pick(v)
        return x
      }
    `)).toThrow(/it can return Text \| Integer/);
  });

  it('an earlier clause that takes anything wins', () => {
    expect(() => compileTree(`
      pick = (n Anything) -> { return "a" }
      pick << (n Text) -> { return 1 }
      @g = {
        x Integer = pick("q")
        return x
      }
    `)).toThrow(/it can return Text/);
  });

  it('selects by arity', () => {
    expect(() => compileTree(`
      pick = (n Integer) -> { return "a" }
      pick << (a Integer, b Integer) -> { return 1 }
      @g = {
        x Text = pick(1, 2)
        return x
      }
    `)).toThrow(/'x Text' to 'pick\(\)' — it can return Integer/);
  });

  it('checks a public handler', () => {
    expect(() => compileTree(`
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
        f: ['=f',
          { args: 'Integer', re: 'Text', writes: false },
          { args: 'Text', re: 'Integer', writes: false },
        ],
      },
    } }] };
    expect(() => compileTree(`
      use Svc = "./s"
      @g = {
        x Integer = Svc.f(1)
        return x
      }
    `, docs)).toThrow(/'x Integer' to 'Svc\.f\(\)' — it can return Text/);
  });
});

describe('a dependency instance held in a handler\'s local', () => {
  it('checks its members', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (Text) }
      @g = {
        t = Thing(a: 5)
        t.nope()
        return 1
      }
    `)).toThrow(/'Thing' has no function 'nope'/);
  });

  it('checks a caller\'s annotation', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (Text) }
      @g = {
        t = Thing(a: 5)
        x Integer = t.get()
        return x
      }
    `)).toThrow(/'x Integer' to 't\.get\(\)' — it can return Text/);
  });
});

// An unannotated bind of a call on an actor takes the reply's sole positional; one of a reply
// with none is refused.
describe('an unannotated bind of a call on an actor', () => {
  it('is refused on a named reply', () => {
    expect(() => compileTree(`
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
