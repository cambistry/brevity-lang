import { compileTree, functionIn, printContract, printSlot } from '../helpers.js';

// A call's args are checked against its params wherever the call stands.
describe("a body's own function's call — compile errors", () => {
  it('by type and by arity', () => {
    expect(() => compileTree(`
      @local = {
        f = (n Integer) -> n
        return f("x")
      }
    `)).toThrow("'f()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      @local = {
        f = (n Integer) -> n
        return f(1, 2)
      }
    `)).toThrow("'f()' call doesn't match any function signature: (Integer). Got 2 positional.");
  });

  it('in a block of it, and in a lambda written in it', () => {
    expect(() => compileTree(`
      @local = (c Boolean) -> {
        f = (n Integer) -> n
        if (c) { return f("x") }
        return 0
      }
    `)).toThrow("'f()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      @local = {
        f = (n Integer) -> n
        g = () -> f("x")
        return g()
      }
    `)).toThrow("'f()' positional arg 1: 'Text' is not assignable to 'Integer'");
  });
});

describe("a param hides the file's function of its name", () => {
  const tree = compileTree(`
    f = (n Integer) -> n
    @param = (f Text) -> f
    @called = (f (Text) -> (Text)) -> f("x")
  `);

  it('is read, and called, by its own type', () => {
    expect(printContract(functionIn(tree, '@param'))).toMatch(/^@param replies \["Text"\]/);
    expect(printContract(functionIn(tree, '@called'))).toMatch(/^@called replies \["Text"\]/);
  });
});

describe("an expression lambda's body is checked as a braced one's — compile errors", () => {
  it("a call of the file's function, and a constructor's", () => {
    expect(() => compileTree(`
      one = (n Integer) -> n
      @unbraced = {
        g = () -> one("x")
        return g()
      }
    `)).toThrow("'one()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      D = (n Integer) -> *{ @a = { return n } }
      @ctor = {
        s = "x"
        go = () -> D(s).a()
        return go()
      }
    `)).toThrow("'D()' constructor positional arg 1: 'Text' is not assignable to 'Integer'");
  });
});

describe("a spread's values, each by its own type — compile errors", () => {
  it('positional, named, held, piped, a method’s', () => {
    expect(() => compileTree(`
      add = (a Integer, b Integer) -> a + b
      tx = () -> { return "a", 2 }
      @spread = { return add(...tx()) }
    `)).toThrow("'add()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      addn = (a: Integer, b: Integer) -> a + b
      tn = () -> { return a: "x", b: 2 }
      @spread = { return addn(...tn()) }
    `)).toThrow("'addn()' named arg 'a': 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      add = (a Integer, b Integer) -> a + b
      @spread = {
        ...t = ("a", 2)
        return add(...t)
      }
    `)).toThrow("'add()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      add = (a Integer, b Integer) -> a + b
      tx = () -> { return "a", 2 }
      @spread = { return tx() |> add }
    `)).toThrow("'add()' positional arg 1: 'Text' is not assignable to 'Integer'");
    expect(() => compileTree(`
      D = () -> *{ @add = (a Integer, b Integer) -> a + b }
      tx = () -> { return "a", 2 }
      @spread = {
        d = D()
        return d.add(...tx())
      }
    `)).toThrow("'D.add()' positional arg 1: 'Text' is not assignable to 'Integer'");
  });
});

describe('a method that doesn’t exist — compile errors', () => {
  it("in a lambda's body", () => {
    expect(() => compileTree(`
      D = (n Integer) -> *{ @a = { return n } }
      @method = {
        d = D(1)
        go = () : Integer -> d.nope()
        return go()
      }
    `)).toThrow("'D' has no method 'nope' (available: a)");
  });

  it("on a pipe's clause's head, a built-in value's or a class's", () => {
    expect(() => compileTree(`
      @piped = (k Integer) -> {
        r Integer = k |> ((k > 5) -> 0
          y -> y.nope())
        return r
      }
    `)).toThrow("'y.nope(…)': an Integer has no method 'nope'");
    expect(() => compileTree(`
      D = (n Integer) -> *{ @a = { return n } }
      @piped = {
        r Integer = D(1) |> (y -> y.nope())
        return r
      }
    `)).toThrow("'D' has no method 'nope' (available: a)");
  });
});

describe("a pipe's clause's head of no type written", () => {
  const tree = compileTree(`
    D = (n Integer) -> *{ @a = { return n } }
    @piped = {
      r Integer = D(1) |> (y -> y.a())
      return r
    }
    @guarded = (k Integer) -> {
      r Integer = D(k) |> ((k > 5) -> 0
        y -> y.a())
      return r
    }
  `);
  const heads = tree.actors.find(a => a.name == null).functions.filter(f => /^__clauses/.test(f.name)).flatMap(f => f.params).filter(p => p.name === 'y');

  it("is its arg's type, a construction's included, whose ops it's sent", () => {
    expect(heads.map(printSlot)).toEqual(["y D decoded", "y D decoded"]);
  });
});

describe('a function with a param it can do without', () => {
  const tree = compileTree(`
    h = (x Integer = 1) -> x
    hn = (by: Integer = 2) -> by
    @h = { return &h }
    @hn = { return &hn }
  `);

  it('shows it bracketed in its type', () => {
    expect(printContract(functionIn(tree, '@h'))).toContain('([Integer]) -> (Integer)');
    expect(printContract(functionIn(tree, '@hn'))).toContain('([by: Integer]) -> (Integer)');
  });

  it("serves a slot that gives it, or doesn't; one it needs, only a slot that gives it — compile errors", () => {
    expect(() => compileTree(`
      call0 = (f () -> (Integer)) -> { return f() }
      h = (x Integer) -> x
      @r = { return call0(&h) }
    `)).toThrow("'call0()' positional arg 1: '(Integer) -> (Integer)' is not assignable to '() -> (Integer)'");
    expect(() => compileTree(`
      callOpt = (f ([Integer]) -> (Integer)) -> { return f() }
      h = (x Integer) -> x
      @r = { return callOpt(&h) }
    `)).toThrow("'callOpt()' positional arg 1: '(Integer) -> (Integer)' is not assignable to '([Integer]) -> (Integer)'");
  });
});

describe('a typed bind of a function type, judged as a function slot is', () => {
  const tree = compileTree(`
    h = (x Integer = 1) -> x
    c *() -> (Integer) = (x Integer = 1) -> x
    @lambda = { f () -> (Integer) = (x Integer = 1) -> x; return f() }
    @given = { f (Integer) -> (Integer) = (x Integer = 1) -> x; return f(4) }
    @ref = { f () -> (Integer) = &h; return f() }
    @optional = { f ([Integer]) -> (Integer) = (x Integer = 3) -> x; return f() + f(1) }
    @named = { f (k: Integer) -> (Integer) = (k: Integer, j Integer = 2) -> k + j; return f(k: 1) }
  `);

  it('takes a function with a param it can do without', () => {
    expect(printContract(functionIn(tree, '@lambda'))).toMatch(/^@lambda replies \["Integer"\]/);
    expect(printContract(functionIn(tree, '@optional'))).toMatch(/^@optional replies \["Integer"\]/);
  });

  it('refuses one with a param it needs, showing its type as written — compile errors', () => {
    for (const [bind, declared, is] of [
      ['f () -> (Integer) = (x Integer) -> x', '() -> (Integer)', '(Integer) -> (Integer)'],
      ['f ([Integer]) -> (Integer) = (x Integer) -> x', '([Integer]) -> (Integer)', '(Integer) -> (Integer)'],
      ['f (Text) -> (Integer) = (x Integer = 1) -> x', '(Text) -> (Integer)', '([Integer]) -> (Integer)'],
      ['f () -> (Integer) = (k: Integer) -> k', '() -> (Integer)', '(k: Integer) -> (Integer)'],
      ['f () -> (Integer) = &g', '() -> (Integer)', '(Integer) -> (Integer)'],
    ]) {
      expect(() => compileTree(`
        g = (x Integer) -> x
        @r = { ${bind}; return f() }
      `)).toThrow(`'f' is declared ${declared}, and this function is ${is}`);
    }
    expect(() => compileTree(`
      g = (x Integer) -> x
      c *() -> (Integer) = &g
    `)).toThrow("'c' is declared () -> (Integer), and this function is (Integer) -> (Integer)");
    expect(() => compileTree(`
      @r = (h (Text) -> (Integer)) -> { f () -> (Integer) = h; return f() }
    `)).toThrow("'f' is declared () -> (Integer), and 'h' is (Text) -> (Integer)");
  });

  it('takes a call replying a function; refuses a value no function — compile errors', () => {
    expect(printContract(functionIn(compileTree(`
      mk = () -> (x Integer) -> x + 1
      @call = { f (Integer) -> (Integer) = mk(); return f(2) }
    `), '@call'))).toMatch(/^@call replies \["Integer"\]/);
    for (const [bind, is] of [
      ['f () -> (Integer) = g', "'g()' is Integer"],
      ['f () -> (Integer) = n', "'n' is Integer"],
      ['f () -> (Integer) = 5', "'5' is Integer"],
    ]) {
      expect(() => compileTree(`
        g = (x Integer = 1) -> x
        @r = (n Integer) -> { ${bind}; return f() }
      `)).toThrow(`'f' is declared () -> (Integer), and ${is}, which isn't a function`);
    }
  });
});
