import { compileTree } from '../helpers.js';

describe('over — compile errors', () => {
  it('bare function name without & throws', () => {
    expect(() => compileTree(`
      @test = () -->
        triple = (n Integer) ->  n * 3
        nums List[Integer] = [1, 2, 3]
        result List[Integer] = over(nums, triple)
        return :result
      end @test
    `)).toThrow(/use &triple/);
  });

  // `over`, `reduce` and `List.sort(xs) fn` go through a List.
  it('over a value known not to be a List', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        r List[Integer] = over(n) (i Integer) -> { i }
        return r
      }
    `)).toThrow("'over' goes through a List, got Integer");
  });

  it('reduce of a value known not to be a List', () => {
    expect(() => compileTree(`
      @g = (n Integer) -> {
        r List[Integer] = reduce([], n) (acc List[Integer], i Integer) -> { List.append(acc, i) }
        return r
      }
    `)).toThrow("'reduce' goes through a List, got Integer");
  });

  it('List.sort of a value known not to be a List', () => {
    expect(() => compileTree(`
      @h = (t Text) -> {
        r List[Text] = List.sort(t) (a Text) -> { a }
        return r
      }
    `)).toThrow("'List.sort' goes through a List, got Text");
  });
});
