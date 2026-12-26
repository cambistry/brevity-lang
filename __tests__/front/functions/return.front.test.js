import { compileTree } from '../helpers.js';

describe('function return — all forms', () => {
  it('plain assign from 2-positional return → compile error', () => {
    expect(() => compileTree(`
      @arityError = () -->
        fn = (x Integer) -> { return (x as Integer, x as Integer) }
        a Integer = fn(5)
        return result: a
      end @arityError
    `)).toThrow("'fn()' replies 2 values, and this takes one value");
  });
});
