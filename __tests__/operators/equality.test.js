import { compileSource } from '../helpers.js';

// Equality is `==` and `!=`. A third `=` is not an operator: it fails as any stray token
// does.

describe('== and != — compile errors', () => {
  it('=== is not an operator', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> { return a === 1 }
    `)).toThrow();
  });

  it('!== is not an operator', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> { return a !== 1 }
    `)).toThrow();
  });
});
