import { expectBehavior, compileSource } from '../helpers.js';

// The right side is a tuple, every value read first; each item on the left takes its part, as
// it would on a line of its own: a cell, with its sigil and `*Type`, or a plain name. A call's
// reply is a tuple, taken apart the same way. (`@solo`: a public cell from a call, on a line of its own.)
describe('parallel assignment declaring cells', () => {
  const script = `
    window = () -> { return 3, 4 }
    seven = () -> 7
    @solo *Integer = seven()
    @offset *Integer, @height *Integer = 0, 7
    depth *Integer, n = 2, 5
    @left *Integer, @top *Integer = window()

    @actor = {
      return solo: @solo, offset: @offset, height: @height, depth: depth, n: n, left: @left, top: @top
    }
    @body = (k Integer) -> {
      a *Integer, b = k, 1
      c *Integer, d *Integer = window()
      #p *Integer, _ = k + 1, 0
      return a: a, b: b, c: c, d: d, p: #p
    }
  `;

  it("at the actor's level and in a body, from a list or a call's reply", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'actor', from: 'c' } },
      { output: { id: '1', re: [{ solo: 7, offset: 0, height: 7, depth: 2, n: 5, left: 3, top: 4 }], ty: [{ solo: 'Integer', offset: 'Integer', height: 'Integer', depth: 'Integer', n: 'Integer', left: 'Integer', top: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: 'height', from: 'c' } },
      { output: { id: '2', re: [7], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[9], 'body'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [{ a: 9, b: 1, c: 3, d: 4, p: 10 }], ty: [{ a: 'Integer', b: 'Integer', c: 'Integer', d: 'Integer', p: 'Integer' }], to: 'c' } },
    );
  });
});

describe('parallel assignment declaring cells: errors', () => {
  it('a written tuple holds one value per item', () => {
    expect(() => compileSource(`
      @offset *Integer, @height *Integer = 0, 7, 9
    `)).toThrow("Arity mismatch: '@offset *Integer, @height *Integer = (0, 7, 9)' takes 2 positional values, and the tuple holds 3");
  });

  it("a call's reply holds one value per item", () => {
    expect(() => compileSource(`
      window = () -> { return 3, 4, 5 }
      @body = {
        c *Integer, d *Integer = window()
        return c: c, d: d
      }
    `)).toThrow("Arity mismatch: 'window()' returns 3 positional values, and this destructure takes 2");
  });

  it('every value is read before any item is declared', () => {
    expect(() => compileSource(`
      c *Integer, k = 5, c
    `)).toThrow("'c' is read before its declaration (by 'c, k') — declare 'c' above it");
  });

  it("a private cell doesn't parse at an actor's level, as on a line of its own", () => {
    expect(() => compileSource(`
      #n *Integer, k = 5, 1
    `)).toThrow("'#n *Integer' doesn't parse at an actor's level, on a line of its own or in a destructure");
  });

  it("a public cell is declared at an actor's level", () => {
    expect(() => compileSource(`
      @body = (k Integer) -> {
        @a *Integer, b = k, 1
        return b: b
      }
    `)).toThrow("'@a *Integer': a public cell is declared at an actor's level, not in a function's body");
  });
});
