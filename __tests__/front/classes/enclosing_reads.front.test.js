import { compileTree } from '../helpers.js';

describe('a class reaches only the actors it is declared in', () => {
  it('a sibling\'s cell is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        x *Integer = 1
      }

      B = () -> *{
        @get = { return x }
      }
    `)).toThrow("'x' is not defined");
  });

  it('a cell of a class nested in a sibling is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        In = () -> *{
          y *Integer = 1
        }
      }

      B = () -> *{
        Near = () -> *{
          @get = { return y }
        }
      }
    `)).toThrow("'y' is not defined");
  });

  it('a cell of a class nested inside it is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        In = () -> *{
          y *Integer = 1
        }

        @get = { return y }
      }
    `)).toThrow("'y' is not defined");
  });

  it('constructing a class nested in a sibling is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        In = () -> *{}
      }

      B = () -> *{
        @make = { i = In() }
      }
    `)).toThrow(/'In' is declared inside 'A', so only that class and the classes inside it can construct it/);
  });

  it('constructing a nested class from the file is a compile error', () => {
    expect(() => compileTree(`
      A = () -> *{
        In = () -> *{}
      }

      @make = { i = In() }
    `)).toThrow(/'In' is declared inside 'A', so only that class and the classes inside it can construct it/);
  });

  it('a class an instance declares is never public', () => {
    expect(() => compileTree(`
      A = () -> *{
        @In = () -> *{}
      }
    `)).toThrow("'@In' is declared in an instance of 'A', and a class an instance declares is its own: write 'In'");
  });
});
