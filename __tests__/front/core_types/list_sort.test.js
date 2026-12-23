import { compileTree } from '../helpers.js';

describe('List.sort by a function — compile errors', () => {
  it('a function of three params', () => {
    expect(() => compileTree(`
      @g = () -> {
        xs List[Integer] = [1]
        v List[Integer] = List.sort(xs) (a Integer, b Integer, c Integer) -> { a > b }
        return v
      }
    `)).toThrow("'sort''s function takes one value (a key) or two (whether the first sorts before the second)");
  });

  it('a function param of three values, by its name', () => {
    expect(() => compileTree(`
      g = (c (Integer, Integer, Integer) -> (Boolean)) -> List.sort([1], &c)
      @h = { return g((a Integer, b Integer, k Integer) -> a > b) }
    `)).toThrow("'sort''s function takes one value (a key) or two (whether the first sorts before the second)");
  });

  it('a name no function in scope has', () => {
    expect(() => compileTree(`
      @g = (n Integer) -> List.sort([n], &nope)
    `)).toThrow("'nope' is not defined");
  });
});
