import { compileTree } from '../helpers.js';

describe("a lambda in a function-typed cell is held to the cell's type", () => {
  it("its header's reply type", () => {
    expect(() => compileTree('h *(Integer) -> (Integer) = (x Integer) : Text -> "a"')).toThrow("'h' is declared (Integer) -> (Integer), and this function is (Integer) -> (Text) (line 1)");
  });

  it("named at the cell's own line", () => {
    expect(() => compileTree(`
      x Integer = 1

      h *(Integer) -> (Integer) = (x Integer) : Text -> "a"
      y Integer = 2
    `)).toThrow("'h' is declared (Integer) -> (Integer), and this function is (Integer) -> (Text) (line 4)");
  });

  it("its header's reply type, a function-typed input beside it", () => {
    expect(() => compileTree('ap *(f: (Integer) => (Integer)) -> (Integer) = (f: (Integer) => (Integer)) : Text -> "a"')).toThrow("'ap' is declared (f: (Integer) => (Integer)) -> (Integer), and this function is (f: (Integer) => (Integer)) -> (Text)");
  });

  it('a positional function-typed input', () => {
    expect(() => compileTree('pa *(() -> (Integer)) -> (Integer) = (k () -> (Text)) -> 1')).toThrow("'pa' is declared (() -> (Integer)) -> (Integer), and this function is (() -> (Text)) -> (Integer)");
  });
});
