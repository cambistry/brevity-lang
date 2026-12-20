import { compileSource, expectBehavior } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A body after params follows its arrow: `(params) -> { body }`, `(params) -> *{ body }`,
// or lineal, `(params) -->`. `(params) { body }` is no form. A function of no params
// writes `{ body }` or `() -> { body }`, one AST; a class of none `*{ body }` or
// `() -> *{ body }`.
// ═══════════════════════════════════════════════════════════════════════════════

describe('no params: the braced body and the arrow give one AST', () => {
  it('private function', () => {
    expect(JSON.stringify(extract('f = () -> { 5 }\n').ast)).toBe(JSON.stringify(extract('f = { 5 }\n').ast));
  });

  it('public handler', () => {
    expect(JSON.stringify(extract('@g = () -> { return 1 }\n').ast)).toBe(JSON.stringify(extract('@g = { return 1 }\n').ast));
  });

  it('class', () => {
    expect(JSON.stringify(extract('C = () -> *{ @get = () -> 1 }\n').ast)).toBe(JSON.stringify(extract('C = () -> actor { @get = () -> 1 }\n').ast));
  });
});

describe('a body after params takes its arrow — compile errors', () => {
  const missing = "Expected '->' or '-->' after the params, got '{'";
  const missingBeforeStar = "Expected '->' or '-->' after the params, got STAR '*'";

  it('a private function', () => {
    expect(() => compileSource(`
      f = (a Integer) { a + 1 }
      @g = () -> f(1)
    `)).toThrow(missing);
  });

  it('a `#` function', () => {
    expect(() => compileSource(`
      #f = (a Integer) { a * 2 }
      @g = () -> #f(1)
    `)).toThrow(missing);
  });

  it('a public handler', () => {
    expect(() => compileSource(`
      @g = (a: Integer) { return a + 1 }
    `)).toThrow(missing);
  });

  it('a public handler with no params, `()`', () => {
    expect(() => compileSource(`
      @g = () { return 1 }
    `)).toThrow(missing);
  });

  it('a return type before the body', () => {
    expect(() => compileSource(`
      @g = (a Integer) : Integer { a }
    `)).toThrow(missing);
  });

  it('a public handler, its body on the lines after its params', () => {
    expect(() => compileSource(`
      @g = (a: Integer, b: Integer)
        return (c: (a + b))
    `)).toThrow("Expected '->' or '-->' after the params, got KEYWORD 'return' (line 3)");
  });

  it('a public handler, its body on the same line', () => {
    expect(() => compileSource(`
      @g = (...args) a, b = args; return result: a
    `)).toThrow("Expected '->' or '-->' after the params, got IDENT 'a' (line 2)");
  });

  it('a private function, its body on the lines after its params', () => {
    expect(() => compileSource(`
      f = (a Integer, b Integer)
        a + b
      @g = () -> f(1, 2)
    `)).toThrow();
  });

  it('a `#` function, its body on the lines after its params', () => {
    expect(() => compileSource(`
      #f = (a Integer)
        a + 1
      @g = () -> #f(1)
    `)).toThrow();
  });

  it('a set handler', () => {
    expect(() => compileSource(`
      v *Integer = 0
      set = (n Integer) { v <- n }
    `)).toThrow(missing);
  });

  it('an update handler', () => {
    expect(() => compileSource(`
      C = () -> *{
        v *Integer = 0
        update = (n Integer) { v <- n }
      }
      @g = () -> 1
    `)).toThrow(missing);
  });

  it('a class', () => {
    expect(() => compileSource(`
      C = (a Integer) *{ @get = () -> a }
    `)).toThrow(missingBeforeStar);
  });

  it('a public class', () => {
    expect(() => compileSource(`
      @C = (a Integer) *{ @get = () -> a }
    `)).toThrow(missingBeforeStar);
  });

  it('the file\'s header', () => {
    expect(() => compileSource(`
      ( value Integer ) *{
        @get = () -> value
      }
    `)).toThrow(missingBeforeStar);
  });

  it('a local function', () => {
    expect(() => compileSource(`
      @g = {
        h = (n Integer) { n + 1 }
        r Integer = h(1)
        return r
      }
    `)).toThrow(missing);
  });

  it('a trailing block', () => {
    expect(() => compileSource(`
      xs *List[Integer] = [1]
      @g = { r List[Integer] = over(xs) (x) { x + 1 }; return r }
    `)).toThrow(missing);
  });

  it('a subscription\'s callback', () => {
    expect(() => compileSource(`
      n *Integer = 0
      m *Integer = 0
      @g. = { sub n, (v Integer) { m <- v } }
    `)).toThrow(missing);
  });
});

describe('the arrow before a braced body — compiles and runs', () => {
  const script = `
    Box = (value Integer) -> *{
      @get = () -> result: value
    }

    @local = () -->
      fn = (a Integer) -> { a + 1 }
      result Integer = fn(5)
      return :result
    end @local

    @add = (a: Integer, b: Integer) -> { return sum: a + b }

    @construct = { b = Box(7); :result = b.get(); return :result as Integer }
  `;

  it('local function with arrow-brace body is callable', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  it('public handler with arrow-brace body replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { add: { a: 3, b: 4 } }, 'ty': { a: 'Integer', b: 'Integer' }, fr: 'c' } },
      { output: { id: '1', 'ty': { sum: 'Integer' }, re: { sum: 7 }, to: 'c' } },
    );
  });

  it('class with arrow-brace body constructs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'construct', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('lambda arrow-brace body still works', () => {
    expect(() => compileSource(`
      @test = { f = (x Integer) -> { x + 1 }; result Integer = f(1); return result: result }
    `)).not.toThrow();
  });
});

// An arrow follows its function's params: `()`, `(x)`, or a bare `x`. With nothing
// before it, `->` opens nothing, and fails as any stray token does.
describe('an arrow follows params', () => {
  it('a bare param takes a block body after its arrow', () => {
    expect(() => compileSource(`
      ap = (f (Integer) -> (Integer)) -> f(1)
      @g = { r Integer = ap(x -> { x }); return r }
    `)).not.toThrow();
  });

  it('a one-line body', () => {
    expect(() => compileSource(`
      @get = -> 1
    `)).toThrow();
  });

  it('a block body', () => {
    expect(() => compileSource(`
      @get = -> { return 1 }
    `)).toThrow();
  });

  it('a lambda value', () => {
    expect(() => compileSource(`
      @h = {
        f = -> 1
        return 2
      }
    `)).toThrow();
  });

  it('a lambda argument', () => {
    expect(() => compileSource(`
      f = (g Function) -> { g }
      @h = () -> f(-> 1)
    `)).toThrow();
  });

  it('a lineal body', () => {
    expect(() => compileSource(`
      @get = () -->
        -> 1
      end @get
    `)).toThrow();
  });

  it('a class body', () => {
    expect(() => compileSource(`
      C = -> *{ @n = () -> 1 }
    `)).toThrow();
  });

  it('an as clause', () => {
    expect(() => compileSource(`
      C = () -> *{
        as Integer = -> 1
      }
    `)).toThrow();
  });

  it('a bare param without an arrow takes no block', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      add = a, b -> a + b
      @g = { v Integer = add(2, 3); return v }
    `)).toThrow("Param 'a' of 'add' needs a type");
  });

  it('right of `=`, in a body', () => {
    expect(() => compileSource(`
      @product = (x Integer, y Integer) -> {
        times = a, b -> a * b
        v Integer = times(x, y)
        return v
      }
    `)).toThrow("Param 'a' of 'times' needs a type");
  });

  it('a line of its own in a multi-line list is one function', () => {
    expect(JSON.stringify(extract(`
      @g = () -> {
        fs = [
          a, b -> a + b
        ]
        return 1
      }
    `).ast.actors[0].functions[0].body[0].value, (k, v) => (k === 'loc' ? undefined : v))).toBe(JSON.stringify(extract(`
      @g = () -> {
        fs = [(a, b) -> a + b]
        return 1
      }
    `).ast.actors[0].functions[0].body[0].value, (k, v) => (k === 'loc' ? undefined : v)));
  });

  it('takes no types', () => {
    expect(() => compileSource(`
      add = a Integer, b Integer -> a + b
    `)).toThrow();
  });

  it('in call args, the comma is the call\'s', () => {
    expect(() => compileSource(`
      ap = (f Function) -> { f }
      @g = () -> ap(a, b -> a + b)
    `)).toThrow();
  });
});
