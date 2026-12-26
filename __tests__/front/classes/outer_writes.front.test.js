import { compileTree } from '../helpers.js';

describe('a class can\'t set a cell that isn\'t `*`', () => {
  it('a file constant is a compile error', () => {
    expect(() => compileTree(`
      fixed = 5
      W = () -> *{ @reset! = { fixed <- 2 } }
    `)).toThrow(/Cannot set 'fixed' — it's a cell of this file that isn't '\*'/);
  });

  it('a class constant is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        k Integer = 1
        In = () -> *{ @reset! = { k <- 2 } }
      }
    `)).toThrow(/Cannot set 'k' — it's a cell of 'A' that isn't '\*'/);
  });
});
