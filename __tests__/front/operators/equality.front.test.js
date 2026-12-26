import { compileTree } from '../helpers.js';

describe('== and != — compile errors', () => {
  it('=== is not an operator', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> { return a === 1 }
    `)).toThrow();
  });

  it('!== is not an operator', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> { return a !== 1 }
    `)).toThrow();
  });
});
