import { compileTree } from '../helpers.js';

describe('List.map, filter, find, sum — compile errors', () => {
  it('a map whose value is unused', () => {
    expect(() => compileTree(`
      @g = () -> {
        xs List[Integer] = [1, 2]
        List.map(xs) (x) -> { x + 1 }
        return 1
      }
    `)).toThrow("A 'map' whose value is unused: 'over' is the form for effects");
  });

  it('a map that is a silent function\'s last statement', () => {
    expect(() => compileTree(`
      @go. = { List.map([1, 2]) (x) -> { x + 1 } }
    `)).toThrow("A 'map' whose value is unused: 'over' is the form for effects");
  });

  it('sum takes no function', () => {
    expect(() => compileTree(`
      @g = () -> {
        xs List[Integer] = [1, 2]
        v Integer = List.sum(xs, &xs)
        return v
      }
    `)).toThrow("'sum' takes a list of numbers, and no function");
  });
});
