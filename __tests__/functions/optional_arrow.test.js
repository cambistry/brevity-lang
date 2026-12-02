import { compileSource, expectBehavior } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Optional `->` before a delimited body. In any delimited function or class
// definition, `(params) -> { body }` is the same as `(params) { body }` (and
// `() -> { body }` the same as `{ body }`); for classes, `*(params) -> { body }`
// is the same as `*(params) { body }`. An arrow follows params: a function of none
// writes `()` (notes/clause-lists-2026-11-25.md, "Arrow params").
// ═══════════════════════════════════════════════════════════════════════════════

describe('optional arrow — same AST as the arrowless form', () => {
  it('private function with params', () => {
    expect(JSON.stringify(extract('f = (a Integer) -> { a + 1 }\n').ast)).toBe(JSON.stringify(extract('f = (a Integer) { a + 1 }\n').ast));
  });

  it('private function without params', () => {
    expect(JSON.stringify(extract('f = () -> { 5 }\n').ast)).toBe(JSON.stringify(extract('f = { 5 }\n').ast));
  });

  it('explicitly private (#) function', () => {
    expect(JSON.stringify(extract('#f = (a Integer) -> { a * 2 }\n').ast)).toBe(JSON.stringify(extract('#f = (a Integer) { a * 2 }\n').ast));
  });

  it('public handler with params', () => {
    expect(JSON.stringify(extract('@g = (a: Integer) -> { return a + 1 }\n').ast)).toBe(JSON.stringify(extract('@g = (a: Integer) { return a + 1 }\n').ast));
  });

  it('public handler without params', () => {
    expect(JSON.stringify(extract('@g = () -> { return 1 }\n').ast)).toBe(JSON.stringify(extract('@g = { return 1 }\n').ast));
  });

  it('set handler', () => {
    expect(JSON.stringify(extract('v *Integer = 0\nset = (n Integer) -> { v <- n }\n').ast))
      .toBe(JSON.stringify(extract('v *Integer = 0\nset = (n Integer) { v <- n }\n').ast));
  });

  it('class with params', () => {
    expect(JSON.stringify(extract('C = *(a Integer) -> { @get = () -> a }\n').ast)).toBe(JSON.stringify(extract('C = *(a Integer) { @get = () -> a }\n').ast));
  });

  it('class without params', () => {
    expect(JSON.stringify(extract('C = *() -> { @get = () -> 1 }\n').ast)).toBe(JSON.stringify(extract('C = *{ @get = () -> 1 }\n').ast));
  });

  it('public class', () => {
    expect(JSON.stringify(extract('@C = *(a Integer) -> { @get = () -> a }\n').ast)).toBe(JSON.stringify(extract('@C = *(a Integer) { @get = () -> a }\n').ast));
  });
});

describe('optional arrow — compiles and runs', () => {
  const script = `
    Box = *(value Integer) -> {
      @get = () -> result: value
    }

    @local
      =
      fn = (a) -> { a + 1 }
      result Integer = fn(5)
      return :result

    @add = (a: Integer, b: Integer) -> { return sum: a + b }

    @construct = { b = Box(7); :result = b.get(); return :result as Integer }
  `;

  it('local function with arrow-brace body is callable', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 6 }], to: 'c' } },
    );
  });

  it('public handler with arrow-brace body replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ a: 3, b: 4 }], 'add'], 'ty': [[{ a: 'Integer', b: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 7 }], to: 'c' } },
    );
  });

  it('class with arrow-brace body constructs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'construct', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  it('lambda arrow-brace body still works', () => {
    expect(() => compileSource(`
      @test = { f = (x) -> { x + 1 }; result Integer = f(1); return result: result }
    `)).not.toThrow();
  });
});

// An arrow follows its function's params: `()`, `(x)`, or a bare `x`. With nothing
// before it, `->` opens nothing, and fails as any stray token does.
describe('an arrow follows params', () => {
  it('a bare param takes a block body after its arrow', () => {
    expect(() => compileSource(`
      f = x -> { x }
      @g = () -> f(1)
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
      f = (g Function) { g }
      @h = () -> f(-> 1)
    `)).toThrow();
  });

  it('a lineal body', () => {
    expect(() => compileSource(`
      @get
        =
        -> 1
    `)).toThrow();
  });

  it('a class body', () => {
    expect(() => compileSource(`
      C = -> *{ @n = () -> 1 }
    `)).toThrow();
  });

  it('an as clause', () => {
    expect(() => compileSource(`
      C = *{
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
// params take parens (notes/clause-lists-2026-11-25.md, "Arrow params").
describe('several bare params', () => {
  const script = `
    add = a, b -> a + b
    @sum = (x Integer, y Integer) {
      v Integer = add(x, y)
      return v
    }
    @product = (x Integer, y Integer) {
      times = a, b -> a * b
      v Integer = times(x, y)
      return v
    }
  `;

  it('right of `=`, in a class and in a body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2, 3], 'sum'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[2, 3], 'product'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a line of its own in a multi-line list is one function', () => {
    expect(JSON.stringify(extract(`
      @g = () {
        fs = [
          a, b -> a + b
        ]
        return 1
      }
    `).ast.actors[0].functions[0].body[0].value, (k, v) => (k === 'loc' ? undefined : v))).toBe(JSON.stringify(extract(`
      @g = () {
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
      ap = (f Function) { f }
      @g = () -> ap(a, b -> a + b)
    `)).toThrow();
  });
});
