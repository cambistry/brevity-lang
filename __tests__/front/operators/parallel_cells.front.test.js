import { compileTree } from '../helpers.js';

describe('parallel assignment declaring cells: errors', () => {
  it('a written tuple holds one value per item', () => {
    expect(() => compileTree(`
      @offset *Integer, @height *Integer = 0, 7, 9
    `)).toThrow("Arity mismatch: '@offset *Integer, @height *Integer = (0, 7, 9)' takes 2 positional values, and the tuple holds 3");
  });

  it("a call's reply holds one value per item", () => {
    expect(() => compileTree(`
      window = () -> { return 3, 4, 5 }
      @body = {
        c *Integer, d *Integer = window()
        return c: c, d: d
      }
    `)).toThrow("Arity mismatch: 'window()' returns 3 positional values, and this destructure takes 2");
  });

  it('every value is read before any item is declared', () => {
    expect(() => compileTree(`
      c *Integer, k = 5, c
    `)).toThrow("'c' is read before its declaration (by 'c, k') — declare 'c' above it");
  });

  it("a private cell doesn't parse at an actor's level, as on a line of its own", () => {
    expect(() => compileTree(`
      #n *Integer, k = 5, 1
    `)).toThrow("'#n *Integer' doesn't parse at an actor's level, on a line of its own or in a destructure");
  });

  it("a public cell is declared at an actor's level", () => {
    expect(() => compileTree(`
      @body = (k Integer) -> {
        @a *Integer, b = k, 1
        return b: b
      }
    `)).toThrow("'@a *Integer': a public cell is declared at an actor's level, not in a function's body");
  });
});
