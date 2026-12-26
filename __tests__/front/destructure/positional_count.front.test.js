import { compileTree } from '../helpers.js';

// A destructure names no more positional slots than the value has: the value's shape is
// known, its callee's returns or its function type's reply, so more is a compile error.
describe('too many positional names — compile errors', () => {
  it('more names than the callee returns', () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2, extra: 3 }
      @go = {
        a, b, c = two()
        return result: c
      }
    `)).toThrow("Arity mismatch: 'two()' returns 2 positional values, and this destructure takes 3");
  });

  it('more names than a function type replies', () => {
    expect(() => compileTree(`
      beyond = (g () -> (Integer, Integer, extra: Integer)) -> {
        a, b, c = g()
        return c
      }
    `)).toThrow("Arity mismatch: 'g()' returns 2 positional values, and this destructure takes 3");
  });
});

// A scalar or a List has no fields, so a named item of its destructure names one it hasn't.
describe('named items of a value with no fields — compile errors', () => {
  it('a scalar', () => {
    expect(() => compileTree(`
      @go = {
        x Integer = 1 + 2
        :value Integer = x + 1
        return :value
      }
    `)).toThrow("'value': an Integer has no field 'value' to destructure");
  });

  it('a List', () => {
    expect(() => compileTree(`
      @go = {
        xs List[Integer] = [1]
        :n Integer = xs
        return :n
      }
    `)).toThrow("'n': a List[Integer] has no field 'n' to destructure");
  });
});
