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

  // A name given by name is settled by its type, where it's bound: one that isn't a function is
  // refused, and hides a file function of its name.
  it('a param of a type that isn\'t a function, named as a file function', () => {
    expect(() => compileTree(`
      larger = (a Integer, b Integer) -> a > b
      @g = (larger Integer) -> List.sort([2, 1], &larger)
    `)).toThrow("'&larger': 'larger' is an Integer, which isn't a function");
  });

  it('a param of no known params, Anything or Function', () => {
    expect(() => compileTree(`
      srt = (c Anything, n Integer) -> List.sort([n, n + 1], &c)
      @g = { return srt((x Integer, y Integer) -> x > y, 1) }
    `)).toThrow("'c' is Anything, so 'List.sort' can't tell a key from a comparator: type it '(T) -> (K)' or '(T, T) -> (Boolean)'");
  });

  it('a name no function in scope has', () => {
    expect(() => compileTree(`
      @g = (n Integer) -> List.sort([n], &nope)
    `)).toThrow("'nope' is not defined");
  });
});
