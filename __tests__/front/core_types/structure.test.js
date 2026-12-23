import { compileTree } from '../helpers.js';

describe('Tuple destructuring — compile errors', () => {
  it('a comma in a destructure is followed by a name', () => {
    expect(() => compileTree(`
      @go = (...args) -> {
        (a,) = args
        return result: a
      }
    `)).toThrow();
  });

  it('Tuple is not a type: an untyped rest param holds any shape', () => {
    expect(() => compileTree(`
      @go = (...args Tuple) -> {
        return ...args
      }
    `)).toThrow("'Tuple' is not a type");
  });
});
