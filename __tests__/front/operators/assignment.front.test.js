import { compileTree } from '../helpers.js';

// A List where a scalar is typed is refused as any other value of the wrong type is: a list
// literal (its type, `List[Text]`) or a List held in a name, bound to a local, passed to a
// param or given to a type's field.
describe('a List where a scalar is typed — compile errors', () => {
  it('a list literal bound to a scalar local', () => {
    expect(() => compileTree(`
      @f = { x Text = ["k"]; return x }
    `)).toThrow("Cannot bind 'x Text' to a value that is List[Text]");
  });

  it('a List held in a name, bound to a scalar local', () => {
    expect(() => compileTree(`
      @f = { xs List[Integer] = [1, 2]; x Integer = xs; return x }
    `)).toThrow("Cannot bind 'x Integer' to a value that is List[Integer]");
  });

  it('a list literal passed to a scalar param', () => {
    expect(() => compileTree(`
      h = (x Text) -> x
      @f = { y Text = h(["k"]); return y }
    `)).toThrow("'h()' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a named field', () => {
    expect(() => compileTree(`
      term P(x: Text)
      @f = { p P = P(x: ["k"]); return 1 }
    `)).toThrow("Type construction 'P(...)' named arg 'x': 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a positional field', () => {
    expect(() => compileTree(`
      term Q(Text)
      @f = { q Q = Q(["k"]); return 1 }
    `)).toThrow("Type construction 'Q(...)' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });
});

// A name's first bind gives it its type, written or taken from its value, and a rebind keeps
// it: the rebind's value is checked as a typed bind's is (a param's type is its name's too).
describe('a rebind keeps the name\'s type — compile errors', () => {
  it('a value of another type, after an untyped bind', () => {
    expect(() => compileTree(`
      @f = {
        a = 1
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it("a value, after an actor's bind", () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> { return n }
      }
      @f = {
        c = Counter(3)
        c = 5
        return c
      }
    `)).toThrow("Cannot bind 'c' to a value that is Integer: a rebind keeps the name's type, Counter");
  });

  it("an actor of another class, after an actor's bind", () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> { return n }
      }
      Other = (m Integer) -> *{
        @get = () -> { return m * 10 }
      }
      @f = {
        c = Counter(3)
        v1 = c.get()
        c = Other(4)
        return v1 + c.get()
      }
    `)).toThrow("Cannot bind 'c' to a value that is Other: a rebind keeps the name's type, Counter. Bind a new name");
  });

  it("an actor of its parent class, after a subclass's actor's bind", () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> { return n }
      }
      Sub = Counter ^ (n Integer, k Integer) -> *{
        super(n)
        @k = () -> { return k }
      }
      @f = {
        c = Sub(4, 5)
        c = Counter(3)
        return c.get()
      }
    `)).toThrow("Cannot bind 'c' to a value that is Counter: a rebind keeps the name's type, Sub. Bind a new name");
  });

  it("an actor of another class, after a typed actor's bind", () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> { return n }
      }
      Other = (m Integer) -> *{
        @get = () -> { return m * 10 }
      }
      @f = {
        c Counter = Counter(3)
        c = Other(4)
        return c.get()
      }
    `)).toThrow("Cannot bind 'c' to a value that is Other: a rebind keeps the name's type, Counter. Bind a new name");
  });

  it('a value of another type, after a typed bind', () => {
    expect(() => compileTree(`
      @f = {
        a Integer = 1
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('another type written on the rebind', () => {
    expect(() => compileTree(`
      @f = {
        a = 1
        a Text = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('a name of another type', () => {
    expect(() => compileTree(`
      @f = {
        b = "t"
        a = 1
        a = b
        return a
      }
    `)).toThrow("Cannot bind 'a' to 'b', which is Text: a rebind keeps the name's type, Integer");
  });

  it('a call replying another type', () => {
    expect(() => compileTree(`
      g = () : Text -> "x"
      @f = {
        a = 1
        a = g()
        return a
      }
    `)).toThrow("Cannot bind 'a' to 'g()' — it can return Text: a rebind keeps the name's type, Integer");
  });

  it('a param', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('a param of a function type, given a value', () => {
    expect(() => compileTree(`
      @g = (f (Integer) -> (Integer)) -> { return (f = 1) }
    `)).toThrow("Cannot bind 'f' to a value that is Integer: a rebind keeps the name's type, (Integer) -> (Integer). Bind a new name");
  });

  it('a tuple of another shape', () => {
    expect(() => compileTree(`
      @f = {
        ...o = (1, 2)
        ...o = (3, n: 4)
        return ...o
      }
    `)).toThrow("Cannot bind 'o' to a value that is (Integer, n: Integer): a rebind keeps the name's type, (Integer, Integer)");
  });

  it('a call\'s reply typing the name first', () => {
    expect(() => compileTree(`
      g = () : Text -> "x"
      @f = {
        a = g()
        a = 1
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Integer: a rebind keeps the name's type, Text. Bind a new name");
  });

  it('a destructure typing the name first', () => {
    expect(() => compileTree(`
      @f = {
        a, b = 1, 2
        a = "x"
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a destructure rebinding the name, from a tuple written out', () => {
    expect(() => compileTree(`
      @f = {
        a = 1
        a, b = "x", 2
        return a
      }
    `)).toThrow("Cannot bind 'a' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });

  it('a destructure rebinding the name, from a call\'s reply', () => {
    expect(() => compileTree(`
      g = () -> { return "x", 2 }
      @f = {
        a = 1
        a, b = g()
        return a + b
      }
    `)).toThrow("Cannot bind 'a' to 'g()' — it can return Text there: a rebind keeps the name's type, Integer. Bind a new name");
  });
});
