import { compileTree } from '../helpers.js';

// A List or a scalar is no actor: a call on one that the parser hasn't taken as its method
// (`List.map(xs, …)`, a cell's bang form) names a method it hasn't, and is an error.
describe('a method call on a value of a built-in type', () => {
  it('a List has no method of its own beyond the List functions', () => {
    expect(() => compileTree(`
      @go = {
        xs List[Integer] = [1, 2]
        return xs.map((x Integer) -> x + 1)
      }
    `)).toThrow("'xs.map(…)': a List[Integer] has no method 'map'");
  });

  it('nor has a value that isn\'t a name, a literal or a call\'s reply', () => {
    expect(() => compileTree(`
      @go = {
        x Integer = (2).total()
        return x
      }
    `)).toThrow("'(…).total(…)': an Integer has no method 'total'");
  });

  it('nor has a Text', () => {
    expect(() => compileTree(`
      @go = {
        t Text = "a"
        return t.shout()
      }
    `)).toThrow("'t.shout(…)': a Text has no method 'shout'");
  });
});

// A field read of a value without that field names it, as a call of a method it hasn't does,
// wherever the read stands, before any 'needs a type': a scalar has no fields.
describe('a field read on a value of a built-in type', () => {
  it('a Text has no field', () => {
    expect(() => compileTree(`
      @go = {
        t Text = "hello"
        result Text = t.upper
        return :result
      }
    `)).toThrow("'t.upper': a Text has no field 'upper' (line 4)");
  });

  it('as a reply', () => {
    expect(() => compileTree(`
      @go = {
        t Text = "hello"
        return t.upper
      }
    `)).toThrow("'t.upper': a Text has no field 'upper' (line 4)");
  });

  it('read through, in an untyped bind', () => {
    expect(() => compileTree(`
      @go = {
        t Text = "hello"
        r = t.upper.lower
        return r
      }
    `)).toThrow("'t.upper': a Text has no field 'upper' (line 4)");
  });

  it('as an arg', () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        return Text.size(n.digits)
      }
    `)).toThrow("'n.digits': an Integer has no field 'digits' (line 3)");
  });

  it('of a field\'s value', () => {
    expect(() => compileTree(`
      term P(a: Integer)
      @go = (p P) -> {
        return p.a.b
      }
    `)).toThrow("'(…).b': an Integer has no field 'b' (line 4)");
  });
});

// A List, a Map and a tuple have no field of a name they haven't either, refused as a scalar's is,
// wherever the read stands.
describe('a field read on a List, a Map or a tuple', () => {
  it('a List\'s, as a reply', () => {
    expect(() => compileTree(`
      @go = (l List[Integer]) -> {
        return l.size
      }
    `)).toThrow("'l.size': a List[Integer] has no field 'size' (line 3)");
  });

  it('a List\'s, in an untyped bind', () => {
    expect(() => compileTree(`
      @go = (l List[Integer]) -> {
        v = l.nope
        return 1
      }
    `)).toThrow("'l.nope': a List[Integer] has no field 'nope' (line 3)");
  });

  it('a List\'s, as an arg', () => {
    expect(() => compileTree(`
      @go = (l List[Integer]) : Integer -> {
        return List.size(l.nope)
      }
    `)).toThrow("'l.nope': a List[Integer] has no field 'nope' (line 3)");
  });

  it('a List\'s, in an interpolation, on its line', () => {
    expect(() => compileTree(`
      @go = (l List[Integer]) : Text -> {
        return "n: #{l.nope}"
      }
    `)).toThrow("'l.nope': a List[Integer] has no field 'nope' (line 3)");
  });

  it('a Map\'s, as a reply', () => {
    expect(() => compileTree(`
      @go = (m Map[Text, Integer]) -> {
        return m.nope
      }
    `)).toThrow("'m.nope': a Map[Text, Integer] has no field 'nope' (line 3)");
  });

  it('a tuple\'s it hasn\'t, a reply\'s', () => {
    expect(() => compileTree(`
      two = () -> (a: 1, b: "x")
      @go = () -> {
        return two().c
      }
    `)).toThrow("'(…).c': a tuple (a: Integer, b: Text) has no field 'c' (line 4)");
  });
});

// A List's element is one value (notes/tuple-is-the-supertype-of-terms-2026-12-19.md): values
// written together, or a function's several, aren't one; a term is.
describe('a List of tuples', () => {
  it('a tuple written in a List is refused', () => {
    expect(() => compileTree(`
      @go = {
        xs = [(1, 2)]
        return xs
      }
    `)).toThrow("a tuple written in a List is 2 values, and a List's element is one value");
  });

  it('a tuple of names written in a List is refused', () => {
    expect(() => compileTree(`
      @go = {
        xs = [(a: 1)]
        return xs
      }
    `)).toThrow("a tuple written in a List is a named value, and a List's element is one value, unnamed");
  });

  it('a tuple held in a name, put in a List, is refused', () => {
    expect(() => compileTree(`
      @go = {
        ...t = (1, 2)
        xs = [t, t]
        return xs
      }
    `)).toThrow("'t' holds 2 values, and a List's element is one value");
  });

  it('a call of several values put in a List is refused', () => {
    expect(() => compileTree(`
      pair = () -> (1, 2)
      @go = {
        xs = [pair()]
        return xs
      }
    `)).toThrow("'pair()' replies 2 values, and a List's element is one value");
  });

  it('one put in a List typed to its element is refused', () => {
    expect(() => compileTree(`
      pair = () -> (1, 2)
      @typed = {
        xs List[Integer] = [pair()]
        return xs
      }
    `)).toThrow("'pair()' replies 2 values, and a List's element is one value");
  });

  it("an instance's call of several values put in a List is refused", () => {
    expect(() => compileTree(`
      K = () -> *{
        @two = () -> (1, 2)
      }
      k = K()
      @go = { return [k.two()] }
    `)).toThrow("'k.two()' replies 2 values, and a List's element is one value");
  });

  it('a List typed to a shape is refused', () => {
    expect(() => compileTree(`
      @go = (xs List[(Integer, k: Text)]) -> xs
    `)).toThrow("'List[(Integer, k: Text)]' takes elements of 2 values, and a List's element is one value");
  });

  // A List function builds its List of what its function gives: a tuple there is refused too.
  it('a List function whose function gives a tuple written out is refused', () => {
    expect(() => compileTree(`
      @go = (cs List[Text]) -> List.map(cs) (c Text) -> (c, k: 2)
    `)).toThrow("the List function's function replies 2 values, and a List's element is one value");
  });

  it('one whose function gives a tuple bound in it is refused', () => {
    expect(() => compileTree(`
      @go = (cs List[Text]) -> {
        List.map(cs) (c Text) -> {
          ...t = (c, k: 2)
          ...t
        }
      }
    `)).toThrow("the List function's function replies 2 values, and a List's element is one value");
  });

  it('one whose function returns a tuple is refused', () => {
    expect(() => compileTree(`
      @go = (cs List[Text]) -> {
        List.map(cs) (c Text) -> {
          return (c, k: 2)
        }
      }
    `)).toThrow("the List function's function replies 2 values, and a List's element is one value");
  });

  it('one given a function by name that replies a tuple is refused', () => {
    expect(() => compileTree(`
      w = (c Text) -> { ...t = (c, k: 2); return ...t }
      @go = (cs List[Text]) -> List.map(cs, &w)
    `)).toThrow("'w' replies 2 values, and a List's element is one value");
  });
});
