import { compileTree } from '../helpers.js';

// One value is taken only where one is asked for: a field among others, or a named one.
describe('a call of several values in a reply of more than it', () => {
  it('a field among others takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @f = { return pair(), 3 }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a named field takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @f = { return r: pair() }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a map\'s function gives one value for each element', () => {
    expect(() => compileTree(`
      pair = (x Integer) -> { return x, x }
      @f = {
        xs List[Integer] = [1, 2]
        return List.map(xs, (x Integer) -> pair(x))
      }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a reduce\'s function gives one value for each element', () => {
    expect(() => compileTree(`
      pair = (x Integer) -> { return x, x }
      @f = {
        xs List[Integer] = [1, 2]
        t Integer = reduce 0, xs, (a Integer, x Integer) -> { return pair(x) }
        t
      }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });
});
