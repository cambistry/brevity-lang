import { compileTree } from '../helpers.js';

describe('@a <- v', () => {
  it('a cell of a built-in scalar has no update: <- writes it', () => {
    expect(() => compileTree(`
      @a *Integer = 3
      @replace! = { @a <| 7 }
    `)).toThrow("'@a <| …': '@a' holds an Integer, which has no update; '@a <- …' writes it");
  });
});

describe('checks', () => {
  it('a bare name is not the published cell', () => {
    expect(() => compileTree(`
      @a *Integer = 3
      @bump! = { a <- a + 1 }
    `)).toThrow(/'a' isn't in scope — the published cell is '@a'/);
    expect(() => compileTree(`
      @a *Integer = 3
      @get = { return a }
    `)).toThrow(/'a' isn't in scope — the published cell is '@a'/);
    expect(() => compileTree(`
      C = () -> *{
        @a *Integer = 3
        @bump! = { a <- 1 }
      }
    `)).toThrow(/published cell is '@a'/);
  });

  it('only a published cell can be written', () => {
    expect(() => compileTree(`
      @f = { return 1 }
      @go! = { @f <- 2 }
    `)).toThrow(/'@f' — it isn't a published cell/);
    // Not the class's, and no actor it's declared in has one (a write to the file's
    // own `@a` is a message to it: outer_writes.test.js).
    expect(() => compileTree(`
      C = () -> *{
        @go! = { @a <- 2 }
      }
      @go = () -> 1
    `)).toThrow("'@a' is not defined");
  });

  it('a write needs !, unless the cell is untracked', () => {
    expect(() => compileTree(`
      @a *Integer = 3
      @bump = { @a <- 1 }
    `)).toThrow(/'@bump' writes/);
  });
});
