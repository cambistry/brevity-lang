import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A body after params follows its arrow: `(params) -> { body }`, `(params) -> *{ body }`,
// or lineal, `(params) -->`. `(params) { body }` is no form. A function of no params
// writes `{ body }` or `() -> { body }`, one AST; a class of none `*{ body }` or
// `() -> *{ body }`.
// ═══════════════════════════════════════════════════════════════════════════════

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
});

