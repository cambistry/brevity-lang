import { compileTree } from '../helpers.js';

describe("a lambda in a function-typed cell is held to the cell's type", () => {
  it("its header's reply type", () => {
    expect(() => compileTree('h *(Integer) -> (Integer) = (x Integer) : Text -> "a"')).toThrow(/function signature mismatch/);
  });

  it("its header's reply type, a function-typed input beside it", () => {
    expect(() => compileTree('ap *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) : Text -> "a"')).toThrow(/function signature mismatch/);
  });

  it('a positional function-typed input', () => {
    expect(() => compileTree('pa *(() -> (Integer)) -> (Integer) = (k () -> (Text)) -> 1')).toThrow(/function signature mismatch/);
  });
});
