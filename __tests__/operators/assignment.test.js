import { expectBehavior, compileSource } from '../helpers.js';

describe('assignment', () => {
  let script = `
    @typedAssign = () -->
      result Integer = if true {
        x Integer = 42
      } else {
        0
      }
      return :result
    end @typedAssign

    @untypedAssign = () -->
      result Integer = if true {
        x Integer
        x = 42 as Integer
      } else {
        0
      }
      return :result
    end @untypedAssign

    @plainLocal = () -->
      x = 40
      result Integer = x + 2
      return :result
    end @plainLocal
    `;

  it('plain local var used in expression before reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plainLocal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('typed assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedAssign', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('untyped assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedAssign', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });
});

// A List where a scalar is typed is refused as any other value of the wrong type is: a list
// literal (its type, `List[Text]`) or a List held in a name, bound to a local, passed to a
// param or given to a type's field.
describe('a List where a scalar is typed — compile errors', () => {
  it('a list literal bound to a scalar local', () => {
    expect(() => compileSource(`
      @f = { x Text = ["k"]; return x }
    `)).toThrow("Cannot bind 'x Text' to a value that is List[Text]");
  });

  it('a List held in a name, bound to a scalar local', () => {
    expect(() => compileSource(`
      @f = { xs List[Integer] = [1, 2]; x Integer = xs; return x }
    `)).toThrow("Cannot bind 'x Integer' to a value that is List[Integer]");
  });

  it('a list literal passed to a scalar param', () => {
    expect(() => compileSource(`
      h = (x Text) -> x
      @f = { y Text = h(["k"]); return y }
    `)).toThrow("'h()' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a named field', () => {
    expect(() => compileSource(`
      term P(x: Text)
      @f = { p P = P(x: ["k"]); return 1 }
    `)).toThrow("Type construction 'P(...)' named arg 'x': 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a positional field', () => {
    expect(() => compileSource(`
      term Q(Text)
      @f = { q Q = Q(["k"]); return 1 }
    `)).toThrow("Type construction 'Q(...)' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });
});

// A name's first bind gives it its type, written or taken from its value, and a rebind keeps
// it: the rebind's value is checked as a typed bind's is (a param's type is its name's too).
describe('a rebind keeps the name\'s type — compile errors', () => {
  it('a value of another type, after an untyped bind', () => {
    expect(() => compileSource(`
      @f = {
        a = 1
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('a value of another type, after a typed bind', () => {
    expect(() => compileSource(`
      @f = {
        a Integer = 1
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('another type written on the rebind', () => {
    expect(() => compileSource(`
      @f = {
        a = 1
        a Text = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('a name of another type', () => {
    expect(() => compileSource(`
      @f = {
        b = "t"
        a = 1
        a = b
        return a
      }
    `)).toThrow("Cannot bind 'a' to 'b', which is Text: a rebind keeps the name's type, Integer");
  });

  it('a call replying another type', () => {
    expect(() => compileSource(`
      g = () : Text -> "x"
      @f = {
        a = 1
        a = g()
        return a
      }
    `)).toThrow("Cannot bind 'a' to 'g()' — it can return Text: a rebind keeps the name's type, Integer");
  });

  it('a param', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('a tuple of another shape', () => {
    expect(() => compileSource(`
      @f = {
        o = (1, 2)
        o = (3, n: 4)
        return o
      }
    `)).toThrow("Cannot bind 'o' to a value that is (Integer, n: Integer): a rebind keeps the name's type, (Integer, Integer)");
  });

  it('a call\'s reply typing the name first', () => {
    expect(() => compileSource(`
      g = () : Text -> "x"
      @f = {
        a = g()
        a = 1
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Integer: a rebind keeps the name's type, Text. Bind a new name");
  });

  it('a destructure typing the name first', () => {
    expect(() => compileSource(`
      @f = {
        a, b = 1, 2
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a destructure rebinding the name, from a tuple written out', () => {
    expect(() => compileSource(`
      @f = {
        a = 1
        a, b = "x", 2
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a destructure rebinding the name, from a call\'s reply', () => {
    expect(() => compileSource(`
      g = () -> { return "x", 2 }
      @f = {
        a = 1
        a, b = g()
        return a + b
      }
    `)).toThrow("Cannot bind 'a' to 'g()' — it can return Text there: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a value of the same type, a literal of the form the type asks for, a tuple of the same shape: fine', () => {
    expect(() => compileSource(`
      g = () -> { return 3, 4 }
      h = () : Text -> "x"
      @f = {
        a = 1
        a = a + 1
        d Decimal = 1.5
        d = 2
        o = (1, n: 2)
        o = (3, n: 4)
        b, c = 1, 2
        b, e = g()
        t = h()
        t = "y"
        return a + b + c + e
      }
    `)).not.toThrow();
  });

  it('a term of another type', () => {
    expect(() => compileSource(`
      term P(Integer)
      term Q(Integer)
      @f = {
        p = P(1)
        p = Q(2)
        return p
      }
    `)).toThrow("Cannot bind 'p' to a value that is Q: a rebind keeps the name's type, P. Bind a new name");
  });

  it('a term of another type, after a typed bind', () => {
    expect(() => compileSource(`
      term P(Integer)
      term Q(Integer)
      @f = {
        p P = P(1)
        p = Q(2)
        return p
      }
    `)).toThrow("Cannot bind 'p' to a value that is Q: a rebind keeps the name's type, P. Bind a new name");
  });

  it('a value where a term was bound', () => {
    expect(() => compileSource(`
      term P(Integer)
      term Q(Integer)
      @f = {
        p P = P(1)
        p = (1)
        return p
      }
    `)).toThrow("Cannot bind 'p' to a value that is Integer: a rebind keeps the name's type, P. Bind a new name");
  });

  it('a List of another element', () => {
    expect(() => compileSource(`
      @f = {
        xs = [1]
        xs = [\"a\"]
        return xs
      }
    `)).toThrow("Cannot bind 'xs' to a value that is List[Text]: a rebind keeps the name's type, List[Integer]. Bind a new name");
  });

  it('a function of another profile', () => {
    expect(() => compileSource(`
      f = (x Integer) -> x
      g = (x Text) -> x
      @h = {
        k = &f
        k = &g
        return 1
      }
    `)).toThrow("Cannot bind 'k' to a value that is (Text) -> (Text): a rebind keeps the name's type, (Integer) -> (Integer). Bind a new name");
  });

  it('an actor of another class', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> { @get = { return n } }
      Other = *(n Integer) -> { @get = { return n } }
      @f = {
        c = Counter(3)
        c = Other(4)
        return 1
      }
    `)).toThrow("Cannot bind 'c' to a value that is Other: a rebind keeps the name's type, Counter. Bind a new name");
  });

  it('an actor where a value was bound', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> { @get = { return n } }
      @f = {
        c = 5
        c = Counter(3)
        return 1
      }
    `)).toThrow("Cannot bind 'c' to a value that is Counter: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a parent class\'s instance where a subclass\'s was bound', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> { @get = { return n } }
      Sub = Counter ^ *(n Integer, m Integer) -> { super(n) }
      @f = {
        c = Sub(4, 5)
        c = Counter(3)
        return 1
      }
    `)).toThrow("Cannot bind 'c' to a value that is Counter: a rebind keeps the name's type, Sub. Bind a new name");
  });

  it('a subclass\'s instance where its parent\'s was bound: fine', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> { @get = { return n } }
      Sub = Counter ^ *(n Integer, m Integer) -> { super(n) }
      @f = {
        c Counter = Counter(3)
        c = Sub(4, 5)
        return c.get()
      }
    `)).not.toThrow();
  });
});

// A rebind of the same type, every kind: a term, a List, a function, an actor of the same class.
describe('a rebind of the same type', () => {
  const script = `
    term P(Integer)
    Counter = *(n Integer) -> { @get = { return n } }
    f = (x Integer) -> x + 1
    g = (x Integer) -> x * 2
    @kinds = {
      p = P(1)
      p = P(2)
      xs = [1]
      xs = [3]
      k = &f
      k = &g
      c = Counter(3)
      c = Counter(4)
      return p, xs, k(5), c.get()
    }
  `;

  it('a term, a List, a function and an actor, each its last value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kinds', fr: 'c' } },
      { output: { id: '1', re: [2, 3, 10, 4], ty: [':P', ['%t', 'List', 'Integer'], 'Integer', 'Integer'], to: 'c' } },
    );
  });
});
