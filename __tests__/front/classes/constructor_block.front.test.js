import { compileTree } from '../helpers.js';

describe('a write in a constructor block — validation', () => {
  it('needs a cell', () => {
    expect(() => compileTree(`
      x <- 1
      @go = { return 1 }
    `)).toThrow(/Cannot set 'x'/);
  });
});
