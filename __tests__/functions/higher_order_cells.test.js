import { compileSource, expectBehavior } from '../helpers.js';

// A cell of a higher-order function type (one taking a function) holds a lambda of that type,
// its reply's type written in its header; a function-typed input is named or positional, in a
// cell's type and a param's alike.
describe('a lambda in a cell of a higher-order function type', () => {
  const script = `
    ap *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) : Integer -> f(1) + 1
    pa *(() -> (Integer)) -> (Integer) = (k () -> (Integer)) -> k() * 2
    @named = { ap(f: (x Integer) -> x + 10) }
    @positional = { pa(() -> 7) }
    param = (g (() -> (Integer)) -> (Integer)) -> g(() -> 4)
    @viaParam = { param((k () -> (Integer)) -> k() + 1) }
    na *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) -> f(2)
    @noHeader = { na(f: (x Integer) -> x * 3) }
    @typedName = {
      t (() -> (Integer)) -> (Integer) = (k () -> (Integer)) -> k() + 20
      return t(() -> 2)
    }
  `;

  it('is called with a named function arg, a positional one, given to a param, with no header, and in a typed name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'positional', fr: 'c' } },
      { output: { id: '2', re: 14, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'viaParam', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'noHeader', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'typedName', fr: 'c' } },
      { output: { id: '5', re: 22, ty: 'Integer', to: 'c' } },
    );
  });
});

describe("a lambda in a function-typed cell is held to the cell's type", () => {
  it("its header's reply type", () => {
    expect(() => compileSource('h *(Integer) -> (Integer) = (x Integer) : Text -> "a"')).toThrow(/function signature mismatch/);
  });

  it("its header's reply type, a function-typed input beside it", () => {
    expect(() => compileSource('ap *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) : Text -> "a"')).toThrow(/function signature mismatch/);
  });

  it('a positional function-typed input', () => {
    expect(() => compileSource('pa *(() -> (Integer)) -> (Integer) = (k () -> (Text)) -> 1')).toThrow(/function signature mismatch/);
  });
});
