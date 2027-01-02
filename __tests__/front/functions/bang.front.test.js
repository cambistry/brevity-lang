import { compileTree } from '../helpers.js';

// A `!` function with no type in its header returns self: a final value would be discarded.
describe('! function — tail errors', () => {
  const discarded = "'@m!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it";

  it('a tail name is an error pointing at the type', () => {
    expect(() => compileTree(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       i }
    `)).toThrow(discarded);
  });

  it('a tail operator expression is an error', () => {
    expect(() => compileTree(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       i + 1 }
    `)).toThrow(discarded);
  });

  it('a tail literal is an error', () => {
    expect(() => compileTree(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       1 }
    `)).toThrow(discarded);
  });

  it('a value in an arrow body is a tail value', () => {
    expect(() => compileTree(`
      @m! = () -> 1
    `)).toThrow(discarded);
  });

  it('a tail value in an else branch is an error', () => {
    expect(() => compileTree(`
      acc *Integer = 0
      @m! = (i Integer) -> { if i == 0 { acc <- 1 } else { 0 } }
    `)).toThrow(discarded);
  });

  it('a value on one path and a fall-through on another is an error', () => {
    expect(() => compileTree(`
      acc *Integer = 0
      @m! = (i Integer) -> { if i == 0 { return i }
       acc <- i }
    `)).toThrow(/write 'return self'/);
  });
});

describe('<- as an expression — validation', () => {
  it('can\'t be a value on the right of `??`, which may not run', () => {
    expect(() => compileTree(`
      a *Integer = 0
      @go! = { x Integer = a ?? (a <- 1)
       return x }
    `)).toThrow(/right of '\?\?'/);
  });

  it('the left side must be a cell', () => {
    expect(() => compileTree(`
      a *Integer = 0
      @go = { x Integer = 1 + a <- 2
       return x }
    `)).toThrow(/left side of '<-' must be a cell/);
  });

  it('a non-cell target is an error', () => {
    expect(() => compileTree(`
      @go = (a Integer) -> { return a <- 2 }
    `)).toThrow("Cannot set 'a' — only 'ref' variables and actor references support '<-'");
  });
});

describe('chains — validation', () => {
  it('a value-returning `!` call on a new actor can\'t be chained on', () => {
    expect(() => compileTree(`
      term Item(name: Text)
      C = () -> *{
        n *Integer = 0
        @pop! = {
          n <- n + 1
          return Item(name: "x")
        }
      }

            @go = {
              n Text = C().pop!().name
              return n
            }
    `)).toThrow(/returns a value here.*bind it first/);
  });

  it('a value-returning `!` call on a held actor can\'t be chained on', () => {
    expect(() => compileTree(`
      term Item(name: Text)
      C = () -> *{
        n *Integer = 0
        @pop! = {
          n <- n + 1
          return Item(name: "x")
        }
      }

            @go = {
              c = C()
              n Text = c.pop!().name
              return n
            }
    `)).toThrow(/returns a value here.*bind it first/);
  });

  describe('from a call on this actor', () => {
    it('a head that returns a value can\'t be chained on', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = @pop!().total()
          return v
        }
      `)).toThrow(/'@pop!' returns a value here.*bind it first/);
    });

    it('a member must be public', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).hidden!()
        }
      `)).toThrow(/'hidden!' isn't a public function/);
    });

    it('a member must exist', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).nope!()
        }
      `)).toThrow(/'nope!' isn't a public function/);
    });

    it('must be a whole value, not an operand', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = 1 + bump!(1).total()
          return v
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('must be a whole value, not a condition', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          if bump!(1).total() == 1 { a <- 2 }
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('must be a whole value, not a loop condition', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          repeat while bump!(1).total() == 1 { a <- 2 }
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('a local function can\'t start one', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          f! = { a <- 1 }
          f!().add!(1)
        }
      `)).toThrow(/can't start from 'f!/);
    });

    it('its effect counts', () => {
      expect(() => compileTree(`
        a *Integer = 0
        @add! = { a <- 1 }
        @total = { return a }
        @go = { return @add!().total() }
      `)).toThrow(/'@go' writes/);
    });

    it('a discarded read at the end is reported', () => {
      expect(() => compileTree(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).total()
        }
      `)).toThrow(/The value of '@total\(\)' is discarded/);
    });
  });
});

describe('a `!` function by name', () => {
  it('a bare name asks for `&`', () => {
    expect(() => compileTree(`
      x *Integer = 0
      bump! = { x <- 1 }
      run! = (f () => ()) -> { f() }
      @go! = {
        run!(bump!)
        return x
      }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a return', () => {
    expect(() => compileTree(`
      x *Integer = 0
      bump! = { x <- 1 }
      run = (f () -> ()) -> { return f() }
      @go = { return run(bump!) }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a function named like a builtin', () => {
    expect(() => compileTree(`
      x *Integer = 0
      bump! = { x <- 1 }
      take = (f () -> ()) -> { f() }
      @go = {
        take(bump!)
        return 1
      }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('taking a reference to a writer counts as a write', () => {
    expect(() => compileTree(`
      x *Integer = 0
      next! = (i Integer) -> {
        x <- i
        return i
      }
      @go = {
        r List[Integer] = over([1], &next!)
        return r
      }
    `)).toThrow(/'@go' writes \(&next!\)/);
  });

  describe('in a `->` slot', () => {
    const rejected = /takes a read-only function here, but '&\S+' writes/;

    it('rejects a `!` function', () => {
      expect(() => compileTree(`
        x *Integer = 0
        bump! = { x <- 1 }
        take = (f () -> ()) -> { f() }
        @go = {
          take(&bump!)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects a silent function', () => {
      expect(() => compileTree(`
        x *Integer = 0
        fire. = { x <- 1 }
        run = (f () -> ()) -> { f() }
        @go = {
          run(&fire.)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects a `=>` param passed on', () => {
      expect(() => compileTree(`
        run = (f () -> ()) -> { f() }
        @go! = (g () => ()) -> {
          run(&g)
          g()
        }
      `)).toThrow(rejected);
    });

    it('rejects one on a class method', () => {
      expect(() => compileTree(`
        x *Integer = 0
        bump! = { x <- 1 }
        C = () -> *{
          @run = (f () -> ()) -> { return 1 }
        }
        @go! = {
          c = C()
          n Integer = c.run(&bump!)
          return n
        }
      `)).toThrow(rejected);
    });

    it('rejects one on a named param', () => {
      expect(() => compileTree(`
        x *Integer = 0
        bump! = { x <- 1 }
        run = (f: () -> ()) -> { f() }
        @go = {
          run(f: &bump!)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects one in a return', () => {
      expect(() => compileTree(`
        x *Integer = 0
        bump! = { x <- 1 }
        run = (f () -> ()) -> {
          f()
          return 1
        }
        @go = { return run(&bump!) }
      `)).toThrow(rejected);
    });

    it('rejects one in a doc param', () => {
      expect(() => compileTree(`
        use Svc = "./svc" as () -> *{ run (f: () -> ()) -> (n: Integer) }
        x *Integer = 0
        bump! = { x <- 1 }
        @go! = {
          s = Svc()
          :n Integer = s.run(f: &bump!)
          return :n
        }
      `)).toThrow(rejected);
    });
  });
});

describe('a function named like a builtin', () => {
  it('the builtin reports a wrong argument count', () => {
    expect(() => compileTree(`
      @go = { return Text.take("abc") }
    `)).toThrow(/'take' takes 2 arguments, got 1/);
    expect(() => compileTree(`
      @go = { return Text.slice("abc") }
    `)).toThrow(/'slice' takes 2 to 3 arguments, got 1/);
    expect(() => compileTree(`
      @go = {
        x Text = Text.take("abc")
        return x
      }
    `)).toThrow(/'take' takes 2 arguments, got 1/);
  });
});

describe('effect arrows in signatures', () => {
  const useWidget = `
    use Widget
    @go. = { x Integer = 1 }
  `;

  it.each([
    ['a read', { 'log.': [{ args: ['Text'], writes: false }] }],
    ['no claim', { 'log.': [{ args: ['Text'] }] }],
  ])('no reply and %s is an error', (_, entry) => {
    expect(() => compileTree(useWidget, { remotes: [{ path: 'Widget', service: { public: entry } }] })).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) -> .` is an error', () => {
    expect(() => compileTree(`
      @a = (cb: (Integer) -> .) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) ~> .` is an error', () => {
    expect(() => compileTree(`
      @a = (cb: (Integer) ~> .) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) ~> self` is an error', () => {
    expect(() => compileTree(`
      @a = (cb: (Integer) ~> self) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) -> (self)` is an error', () => {
    expect(() => compileTree(`
      @a = (cb: (Integer) -> (self)) -> result: 1
    `)).toThrow(/./);
  });

  it('`untracked` is reserved for locals', () => {
    expect(() => compileTree(`
      @go = {
        untracked Integer = 1
        return untracked
      }
    `)).toThrow();
    expect(() => compileTree(`
      @go = (untracked Integer) -> { return 1 }
    `)).toThrow();
  });

  it('a local bound by a bare named param `untracked:` can\'t be read', () => {
    expect(() => compileTree(`
      @go = (untracked: Integer) -> { return untracked }
    `)).toThrow();
  });

  it('an effect arrow is only for signatures', () => {
    expect(() => compileTree(`
      @a = (i Integer) => i
    `)).toThrow(/only for signatures/);
    expect(() => compileTree(`
      @a = (i Integer) ~> i
    `)).toThrow(/only for signatures/);
  });

  it('`...` still needs a silent function', () => {
    expect(() => compileTree(`
      use Logger
      @go. = { Logger.get("x")... }
    `,
      { remotes: [{ path: 'Logger', service: { public: { get: [{ args: ['Text'], re: ['Integer'], writes: false }] } } }] })).toThrow(/needs a silent/);
  });
});

describe('effect enforcement', () => {
  it('a function that writes must say so', () => {
    expect(() => compileTree(`
      a *Integer = 0
      @go = { a <- 1
       return 1 }
    `)).toThrow(/'@go' writes \(a <- …\), so it must be named '@go!' or '@go\.'/);
  });

  it('a param cell does', () => {
    expect(() => compileTree(`
      @go = (x *Integer) -> { x <- 1
       return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('the effect spreads through calls', () => {
    expect(() => compileTree(`
      a *Integer = 0
      bump! = { a <- 1 }
      @go = { bump!()
       return 1 }
    `)).toThrow(/'@go' writes \(bump!\(…\)\)/);
  });

  it('a silent call counts', () => {
    expect(() => compileTree(`
      a *Integer = 0
      fire. = { a <- 1 }
      @go = { fire...
       return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('a named local function answers for its name', () => {
    expect(() => compileTree(`
      a *Integer = 0
      @go! = {
        f = (i Integer) -> { a <- i }
        f(1)
      }
    `)).toThrow(/'f' writes/);
  });

  it('one written as an expression answers for its name too', () => {
    expect(() => compileTree(`
      a *Integer = 0
      bump! = (i Integer) -> { a <- i }
      @go! = {
        f = () -> bump!(1)
        f()
      }
    `)).toThrow("'f' writes (bump!(…)), so it must be named 'f!' or 'f.'");
  });

  it('an anonymous function\'s writes belong to the function defining it', () => {
    expect(() => compileTree(`
      a *Integer = 0
      @go = { x = over([1]) |v| { a <- v }
       return 1 }
    `)).toThrow();
  });

  it('a `!` function that never writes is an error', () => {
    expect(() => compileTree(`
      @go! = { return 1 }
    `)).toThrow(/'@go!' never writes/);
  });

  it('discarding a read is an error', () => {
    expect(() => compileTree(`
      get = { return 1 }
      @go = {
        get()
        return 2
      }
    `)).toThrow(/The value of 'get\(\)' is discarded/);
  });

  it('passing it on first makes a later write count', () => {
    expect(() => compileTree(`
      C = () -> *{
        a *Integer = 0
        @inc! = { a <- 1 }
      }
      keep = (c C) -> { return 1 }
      @make = {
        c = C()
        n Integer = keep(c)
        c.inc!()
        return n
      }
    `)).toThrow(/'@make' writes/);
  });

  it('a held actor\'s write counts', () => {
    expect(() => compileTree(`
           C = () -> *{
             a *Integer = 0
             @inc! = { a <- 1 }
           }
           c = C()
           @go = { c.inc!()
      return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('a foreign writer counts, by its arrow', () => {
    expect(() => compileTree(`
      use Svc
      @go = { Svc.sort(1)
       return 1 }
    `, { remotes: [{ path: 'Svc', service: { public: { sort: [{ args: ['Integer'], re: [':*'], writes: true }] } } }] })).toThrow(/'@go' writes/);
  });

  it('a foreign writer destructured from its use counts, by its arrow, as when called dotted', () => {
    expect(() => compileTree(`
      use :sort = "Svc"
      @go = (n Integer) -> sort(n)
    `, { remotes: [{ path: 'Svc', service: { public: { sort: [{ args: ['Integer'], re: ['Integer'], writes: true }] } } }] })).toThrow(/'@go' writes \(sort\(…\)\)/);
  });

  it('a foreign reader destructured from its use is no write', () => {
    expect(() => compileTree(`
      use :get = "Svc"
      @go! = (n Integer) -> get(n)
    `, { remotes: [{ path: 'Svc', service: { public: { get: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }] })).toThrow(/'@go!' never writes/);
  });

  it('a `->` param rejects a writing function', () => {
    expect(() => compileTree(`
           a *Integer = 0
           run = (f (Integer) -> (Integer)) -> { return f(1) }
           @go! = {
             n Integer = run((i Integer) -> { a <- i
      return i })
             return n
           }
    `)).toThrow(/takes a read-only function/);
  });

  it('a `=>` param accepts one, and calling it counts as a write', () => {
    expect(() => compileTree(`
      run = (f (Integer) => (Integer)) -> { return f(1) }
      @go = { return 1 }
    `)).toThrow(/'run' writes/);
  });

  it('a class that writes while constructing must be `!`', () => {
    expect(() => compileTree(`
      use Svc
      W = () -> *{
        Svc.ping!()
        @get = { return 1 }
      }
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { public: { 'ping!': [{ re: [':*'], writes: true }] } } }] })).toThrow(/Class 'W' writes/);
  });

  it('a file constructor\'s alias and arrow must agree', () => {
    expect(() => compileTree(`
      use Widget = "./w" as (a: Integer) => *{ get () -> (n: Integer) }
      @go = { return 1 }
    `)).toThrow(/alias must be 'Widget!'/);
    expect(() => compileTree(`
      use Widget! = "./w" as (a: Integer) -> *{ get () -> (n: Integer) }
      @go = { return 1 }
    `)).toThrow(/can't carry '!'/);
  });

  describe('discarded reads on typed receivers', () => {
    it('a typed param', () => {
      expect(() => compileTree(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (c C) -> {
          c.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a write-capability param', () => {
      expect(() => compileTree(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (c *C) -> {
          c.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a class param', () => {
      expect(() => compileTree(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        D = (c C) -> *{
          @go = {
            c.g()
            return 1
          }
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a member inherited by the param\'s class', () => {
      expect(() => compileTree(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (u U) -> {
          u.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });
  });

  describe('`->` slots', () => {
    it('rejects a writing function in a type field', () => {
      expect(() => compileTree(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          r = R(f: () -> { a <- 1 }, g!: () -> { a <- 2 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a class method', () => {
      expect(() => compileTree(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          n Integer = c.take(() -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a class param', () => {
      expect(() => compileTree(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          x = C(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in an inherited class param', () => {
      expect(() => compileTree(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          x = D(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a named doc param', () => {
      expect(() => compileTree(`
        use Svc = "./svc" as () -> *{ take (f: () -> ()) -> (n: Integer)
         pos (() -> ()) -> (n: Integer)
         give (f: () => ()) => self }
        a *Integer = 0
        @go! = {
          a <- 0
          s = Svc()
          :n Integer = s.take(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a positional doc param', () => {
      expect(() => compileTree(`
        use Svc = "./svc" as () -> *{ take (f: () -> ()) -> (n: Integer)
         pos (() -> ()) -> (n: Integer)
         give (f: () => ()) => self }
        a *Integer = 0
        @go! = {
          a <- 0
          s = Svc()
          :n Integer = s.pos(() -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });
  });

  describe('`!` functions declared in a body', () => {
    it('a tail value is an error', () => {
      expect(() => compileTree(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = {
            n <- 1
            n
          }
          f!()
        }
      `)).toThrow("'f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
    });

    it('a value on one path and a fall-through on another is an error', () => {
      expect(() => compileTree(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = (b Boolean) -> {
            n <- 1
            if b { return 1 }
          }
          f!(true)
        }
      `)).toThrow(/'f!' returns a value on one path/);
    });

    it('never writing is an error', () => {
      expect(() => compileTree(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = { return 1 }
          v Integer = f!()
        }
      `)).toThrow(/'f!' never writes/);
    });

    it('a write to the enclosing function\'s own cell needs `!` on the name, but not on the enclosing function', () => {
      expect(() => compileTree(`
        @go = {
          m *Integer = 0
          f = { m <- 1 }
          f()
          return m
        }
      `)).toThrow(/'f' writes/);
    });

    it('a write past the enclosing function makes it a writer too', () => {
      expect(() => compileTree(`
        n *Integer = 0
        @go = {
          f! = { n <- 1 }
          f!()
          return 1
        }
      `)).toThrow(/'@go' writes/);
    });
  });
});

describe('a fresh actor writes only itself — validation', () => {
  it('a call that writes past the fresh actor is', () => {
    expect(() => compileTree(`
            use Svc = "./svc" as {
              ping! () => self
              Thing () -> *{ poke! () => self }
            }
            W = () -> *{
              n *Integer = 0
              @hit! = { Svc.ping!() }
            }
          @go = {
        w = W()
        w.hit!()
        return 1
      }
    `)).toThrow(/'@go' writes \(w\.hit!\(…\)\)/);
  });

  it('through its own function, too', () => {
    const src = `
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      W = () -> *{
        @hit! = { @out!() }
        @out! = { Svc.ping!() }
      }
      @go = {
        w = W()
        w.hit!()
        return 1
      }
    `;
    expect(() => compileTree(src)).toThrow(/'@go' writes/);
  });

  it('a fresh actor of a dependency\'s class always counts', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      @go = {
        t = Svc.Thing()
        t.poke!()
        return 1
      }
    `)).toThrow(/'@go' writes/);
  });

  it('a constructor calling its own function that writes past it does', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      W = () -> *{
        @hit! = { Svc.ping!() }
        @hit!()
      }
      @go = { return 1 }
    `)).toThrow(/Class 'W' writes \(@hit!\(…\)\) while constructing/);
  });
});

describe('an anonymous function in a `=>` slot — validation', () => {
  it('has no tail return', () => {
    expect(() => compileTree(`
      a *Integer = 0
      run! = (f () => (Integer)) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          2
        })
      }
    `)).toThrow(/has no tail return.*Did you mean 'return'/);
  });

  it('falling off the end returns self, which a value slot refuses', () => {
    expect(() => compileTree(`
      a *Integer = 0
      run! = (f () => (Integer)) -> { a <- 0 }
      @go! = {
        run!(() -> { a <- 1 })
      }
    `)).toThrow(/returns a value here.*falls off the end, which returns self/);
  });

  it('a `=> self` slot refuses a value', () => {
    expect(() => compileTree(`
      a *Integer = 0
      run! = (f () => self) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          return 2
        })
      }
    `)).toThrow(/returns self here.*returns a value/);
  });

  it('a `=> .` slot refuses a value', () => {
    expect(() => compileTree(`
      a *Integer = 0
      run! = (f () => .) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          return 2
        })
      }
    `)).toThrow(/takes a silent function here/);
  });
});

describe('untracked', () => {
  it('an untracked function can only write untracked state', () => {
    expect(() => compileTree(`
      a *Integer = 0
      untracked @write. = { a <- 1 }
    `)).toThrow(/is untracked, so it can only write untracked state/);
  });

  it('is an error before anything but a declaration', () => {
    expect(() => compileTree(`
      untracked 1
    `)).toThrow(/must come before a declaration/);
  });
});

describe('a type field\'s name matches its arrow — validation', () => {
  it('a writing field must be named with `!`', () => {
    expect(() => compileTree(`
      term T(run: () => (Integer))
      @go = { return 1 }
    `)).toThrow(/Field 'run' holds a writing function \('=>'\), so it must be named 'run!'/);
  });

  it('a read-only field takes no `!`', () => {
    expect(() => compileTree(`
      term T(run!: () -> (Integer))
      @go = { return 1 }
    `)).toThrow(/takes no '!' — name it 'run'/);
    expect(() => compileTree(`
      term T(run!: () ~> (Integer))
      @go = { return 1 }
    `)).toThrow(/takes no '!'/);
  });

  it('a value field takes no `!`', () => {
    expect(() => compileTree(`
      term T(n!: Integer)
      @go = { return 1 }
    `)).toThrow(/Field 'n!' is a value/);
  });

  it('a silent field is named with `.` alone', () => {
    expect(() => compileTree(`
      term T(run!: () => .)
      @go = { return 1 }
    `)).toThrow(/name it 'run\.', without '!'/);
  });

  it('a writing field is called by its whole name', () => {
    expect(() => compileTree(`
      term T(run!: () => (Integer))
      @go! = (t T) -> { return t.run() }
    `)).toThrow(/Field 'run!' on 'T' writes — call it '.run!\(…\)'/);
  });

  it('calling a writing field is a write', () => {
    expect(() => compileTree(`
      term T(run!: () => (Integer))
      @go = (t T) -> { return t.run!() }
    `)).toThrow(/'@go' writes \(t\.run!\(…\)\)/);
  });
});
