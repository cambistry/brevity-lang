import { compileTree } from '../helpers.js';

describe('once, as written', () => {
  it('is reserved', () => {
    expect(() => compileTree('once Integer = 1\n@f = { once }')).toThrow();
  });

  it('takes what it reads in parens', () => {
    expect(() => compileTree('n *Integer = 1\n@f = { once n }')).toThrow(/'once' takes what it reads in parens/);
  });
});
