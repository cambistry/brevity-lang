import { compileTree } from '../helpers.js';

describe('a body after params takes its arrow — compile errors', () => {
  const missing = "Expected '->' or '-->' after the params, got '{'";

  const missingBeforeStar = "Expected '->' or '-->' after the params, got STAR '*'";

  it('a private function', () => {
    expect(() => compileTree(`
      f = (a Integer) { a + 1 }
      @g = () -> f(1)
    `)).toThrow(missing);
  });

  it('a `#` function', () => {
    expect(() => compileTree(`
      #f = (a Integer) { a * 2 }
      @g = () -> #f(1)
    `)).toThrow(missing);
  });

  it('a public handler', () => {
    expect(() => compileTree(`
      @g = (a: Integer) { return a + 1 }
    `)).toThrow(missing);
  });

  it('a public handler with no params, `()`', () => {
    expect(() => compileTree(`
      @g = () { return 1 }
    `)).toThrow(missing);
  });

  it('a return type before the body', () => {
    expect(() => compileTree(`
      @g = (a Integer) : Integer { a }
    `)).toThrow(missing);
  });

  it('a public handler, its body on the lines after its params', () => {
    expect(() => compileTree(`
      @g = (a: Integer, b: Integer)
        return (c: (a + b))
    `)).toThrow("Expected '->' or '-->' after the params, got KEYWORD 'return' (line 3)");
  });

  it('a public handler, its body on the same line', () => {
    expect(() => compileTree(`
      @g = (...args) a, b = args; return result: a
    `)).toThrow("Expected '->' or '-->' after the params, got IDENT 'a' (line 2)");
  });

  it('a private function, its body on the lines after its params', () => {
    expect(() => compileTree(`
      f = (a Integer, b Integer)
        a + b
      @g = () -> f(1, 2)
    `)).toThrow();
  });

  it('a `#` function, its body on the lines after its params', () => {
    expect(() => compileTree(`
      #f = (a Integer)
        a + 1
      @g = () -> #f(1)
    `)).toThrow();
  });

  it('a set handler', () => {
    expect(() => compileTree(`
      v *Integer = 0
      set = (n Integer) { v <- n }
    `)).toThrow(missing);
  });

  it('an update handler', () => {
    expect(() => compileTree(`
      C = () -> *{
        v *Integer = 0
        update = (n Integer) { v <- n }
      }
      @g = () -> 1
    `)).toThrow(missing);
  });

  it('a class', () => {
    expect(() => compileTree(`
      C = (a Integer) *{ @get = () -> a }
    `)).toThrow(missingBeforeStar);
  });

  it('a public class', () => {
    expect(() => compileTree(`
      @C = (a Integer) *{ @get = () -> a }
    `)).toThrow(missingBeforeStar);
  });

  it('the file\'s header', () => {
    expect(() => compileTree(`
      ( value Integer ) *{
        @get = () -> value
      }
    `)).toThrow(missingBeforeStar);
  });

  it('a local function', () => {
    expect(() => compileTree(`
      @g = {
        h = (n Integer) { n + 1 }
        r Integer = h(1)
        return r
      }
    `)).toThrow(missing);
  });

  it('a trailing block', () => {
    expect(() => compileTree(`
      xs *List[Integer] = [1]
      @g = { r List[Integer] = over(xs) (x) { x + 1 }; return r }
    `)).toThrow(missing);
  });

  it('a subscription\'s callback', () => {
    expect(() => compileTree(`
      n *Integer = 0
      m *Integer = 0
      @g. = { sub n, (v Integer) { m <- v } }
    `)).toThrow(missing);
  });
});

// An arrow follows its function's params: `()`, `(x)`, or a bare `x`. With nothing
// before it, `->` opens nothing, and fails as any stray token does.
describe('an arrow follows params', () => {
  it('a one-line body', () => {
    expect(() => compileTree(`
      @get = -> 1
    `)).toThrow();
  });

  it('a block body', () => {
    expect(() => compileTree(`
      @get = -> { return 1 }
    `)).toThrow();
  });

  it('a lambda value', () => {
    expect(() => compileTree(`
      @h = {
        f = -> 1
        return 2
      }
    `)).toThrow();
  });

  it('a lambda argument', () => {
    expect(() => compileTree(`
      f = (g Function) -> { g }
      @h = () -> f(-> 1)
    `)).toThrow();
  });

  it('a lineal body', () => {
    expect(() => compileTree(`
      @get = () -->
        -> 1
      end @get
    `)).toThrow();
  });

  it('a class body', () => {
    expect(() => compileTree(`
      C = -> *{ @n = () -> 1 }
    `)).toThrow();
  });

  it('an as clause', () => {
    expect(() => compileTree(`
      C = () -> *{
        as Integer = -> 1
      }
    `)).toThrow();
  });

  it('a bare param without an arrow takes no block', () => {
    expect(() => compileTree(`
      f = x { x }
      @g = () -> f(1)
    `)).toThrow();
  });
});

// Several bare params, `a, b -> …`, untyped, where nothing to the left owns the
// comma: right of `=`, or a line of its own in a multi-line list. Elsewhere the
// params take parens (notes/clause-lists-2026-11-25.md, "Arrow params"). A function
// bound to a name has its params written (notes/every-name-is-typed-2026-12-08.md), so
// right of `=` they're refused.
describe('several bare params', () => {
  it('right of `=`, in a class', () => {
    expect(() => compileTree(`
      add = a, b -> a + b
      @g = { v Integer = add(2, 3); return v }
    `)).toThrow("Param 'a' of 'add' needs a type");
  });

  it('right of `=`, in a body', () => {
    expect(() => compileTree(`
      @product = (x Integer, y Integer) -> {
        times = a, b -> a * b
        v Integer = times(x, y)
        return v
      }
    `)).toThrow("Param 'a' of 'times' needs a type");
  });

  it('takes no types', () => {
    expect(() => compileTree(`
      add = a Integer, b Integer -> a + b
    `)).toThrow();
  });

  it('in call args, the comma is the call\'s', () => {
    expect(() => compileTree(`
      ap = (f Function) -> { f }
      @g = () -> ap(a, b -> a + b)
    `)).toThrow();
  });
});
