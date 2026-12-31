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

// A file's or a class's own name with no `*` is a value too, in its own functions as in an inner
// class's. A name holding an actor keeps its one meaning: `b <- v` is the actor's `set`.
describe("a file or a class can't set its own name that isn't `*`", () => {
  it("the file's, typed or not", () => {
    for (const decl of ['i Integer = 5', 'i = 5']) {
      expect(() => compileTree(`
        ${decl}
        @show = () -> i
        @go! = () -> { i <- 6 }
      `)).toThrow("Cannot set 'i' — it's a cell of this file that isn't '*', so it can't be set");
    }
  });

  it("a class's, by its own function", () => {
    expect(() => compileTree(`
      C = () -> *{
        i Integer = 5
        @go! = () -> { i <- 6 }
      }
    `)).toThrow("Cannot set 'i' — it's a cell of 'C' that isn't '*', so it can't be set");
  });

  it('a name holding an actor whose class has no set', () => {
    expect(() => compileTree(`
      Box = (x Integer, y Integer) -> *{ }
      b Box = Box(0, 0)
      @go! = () -> { b <- Box(1, 1) }
    `)).toThrow("'b' names a Box, which has no 'set', so 'b <- …' has nothing to send to");
  });
});
