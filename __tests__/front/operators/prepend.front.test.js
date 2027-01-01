import { compileTree } from '../helpers.js';

// `x >> xs` prepends to a cell, as a statement of its own: it gives no value, so one standing
// where a value is taken is refused.
describe('a prepend standing as a value', () => {
  it('is refused in an expression', () => {
    expect(() => compileTree(`
      xs *List[Integer] = [1]
      @go = {
        n Integer = 1 + (0 >> xs)
        return :n
      }
    `)).toThrow("'0 >> xs' prepends to a cell, as a statement of its own: it gives no value (line 4)");
  });

  it('is refused bound', () => {
    expect(() => compileTree(`
      xs *List[Integer] = [1]
      @go = {
        ys = 0 >> xs
        return ys
      }
    `)).toThrow("'0 >> xs' prepends to a cell, as a statement of its own: it gives no value (line 4)");
  });

  it('is a statement, chained', () => {
    expect(() => compileTree(`
      xs *List[Integer] = [1]
      @go! = {
        1 >> 2 >> xs
        return List.size(xs)
      }
    `)).not.toThrow();
  });
});
