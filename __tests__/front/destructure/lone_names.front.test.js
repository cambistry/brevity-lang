import { compileTree } from '../helpers.js';

describe('destructure — key: X resolves by scope', () => {
  it('a local may not take the name of a type in scope', () => {
    expect(() => compileTree(`
      term Pt(Integer)
      f = (n Integer) -> { return value: n }
      @go = { value: Pt Integer = f(7); return result: Pt }
    `))
      .toThrow(/type name is reserved/);
  });
});

describe('public constant — @x = Name(…) needs a type in scope', () => {
  it('a function call is not a constant', () => {
    expect(() => compileTree(`
      f = (n Integer) -> { n + 1 }
      @x = f(1)
    `))
      .toThrow(/'@x' is public — only functions can be public/);
  });
});
