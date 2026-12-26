import { compileTree } from '../helpers.js';

describe('reduce — compile errors', () => {
  it('bare function name without & throws', () => {
    expect(() => compileTree(`
      @test = () -->
        sum = (acc Integer, item Integer) -> acc + item
        nums List[Integer] = [1, 2, 3]
        result Integer = reduce(0, nums, sum)
        return :result
      end @test
    `)).toThrow(/use &sum/);
  });

  it('a reduce whose value nothing uses', () => {
    expect(() => compileTree(`
      @f = {
        xs List[Integer] = [1, 2]
        reduce 0, xs, (a Integer, x Integer) -> a + x
        return 1
      }
    `)).toThrow("A 'reduce' whose value is unused");
  });
});
