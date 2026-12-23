import { compileTree } from '../helpers.js';

describe('List construction + destructure', () => {
  it('[h, ...t] of a value not a List (a rest param\'s Tuple) is refused', () => {
    expect(() => compileTree(`
      @f = (...args) -> {
        [h, ...t] = args
        return h
      }
    `)).toThrow("'h' needs a type: 'args' is its function's args, a tuple, not a List");
  });
});

describe('List — compile errors', () => {
  it('a plural is not a type', () => {
    expect(() => compileTree(`@test = { x Integers = []; return result: 0 }\n`)).toThrow();
  });

  it('`of` is not a type form', () => {
    expect(() => compileTree(`@test = { x List of Integers = []; return result: 0 }\n`)).toThrow();
  });

  it('a container\'s `[` follows its name', () => {
    expect(() => compileTree(`@test = { x List [Integer] = []; return result: 0 }\n`)).toThrow();
  });
});
