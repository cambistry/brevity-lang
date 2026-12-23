import { compileTree } from '../helpers.js';

describe('type patterns refuse', () => {
  it('a value of another type', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      term Size(Integer, Integer)
      @f = (a Integer) -> {
        s = Size(a, a)
        Point(x, y) = s
        return x
      }
    `)).toThrow("'Point(x, y) = s' opens a Point: 's' is a Size");
  });

  it('a positional name on an actor, which opens by its named keys', () => {
    expect(() => compileTree(`
      Counter = *() -->
        @get = () -> 2
      end Counter
      f = (c Counter(g)) -> 1
      @h = () -> f(Counter())
    `)).toThrow("'Counter(g)': an actor opens by its named keys, ':name' or 'key: name', and 'c' is a Counter");
  });

  it('a lone pattern beside other params without its parens', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      f = Point(x, y), n -> x + n
      @g = () -> f(Point(1, 2), 3)
    `)).toThrow();
  });

  it('a pattern with more names than the type has fields', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      f = (Point(x, y, z)) -> x
      @g = () -> f(Point(1, 2))
    `)).toThrow("Arity mismatch: 'Point' has 2 positional fields, and the pattern 'Point(x, y, z)' takes 3");
  });
});
