import { expectBehavior, compileSource } from '../helpers.js';

// `List.sort(xs)` sorts in natural order; with a function, by it: one param is a
// key, sorted in natural order, and two a comparator, true when the first sorts
// before the second. Stable: equal ones keep their order.
describe('List.sort by a function', () => {
  const script = `
    :sort = List
    larger = (a Integer, b Integer) -> a > b
    sorted = (c (Integer, Integer) -> (Boolean), n Integer) -> List.sort([n + 1, n], &c)

    @natural = () -> {
      xs List[Integer] = [3, 1, 2]
      v List[Integer] = sort(xs)
      return v
    }
    @byKey = () -> {
      xs List[Text] = ["bb", "a", "cc", "d"]
      v List[Text] = sort(xs) (t Text) -> { Text.size(t) }
      return v
    }
    @descending = () -> {
      xs List[Integer] = [3, 1, 4, 1, 5]
      v List[Integer] = sort(xs) (a Integer, b Integer) -> { a > b }
      return v
    }
    @byRef = () -> {
      xs List[Integer] = [2, 9, 4]
      v List[Integer] = List.sort(xs, &larger)
      return v
    }
    @byParam = { return sorted((x Integer, y Integer) -> x < y, 4) }
    @byLocal = () -> {
      size = (t Text) -> Text.size(t)
      xs List[Text] = ["bbb", "a", "cc"]
      v List[Text] = List.sort(xs, &size)
      return v
    }
    @inLambda = {
      f = () -> {
        g = (t Text) -> Text.size(t)
        v List[Text] = List.sort(["ccc", "a"], &g)
        return v
      }
      return f()
    }
    @stable = () -> {
      xs List[Text] = ["b2", "a1", "b1", "a2"]
      v List[Text] = sort(xs) (s Text, t Text) -> { Text.take(s, 1) < Text.take(t, 1) }
      return v
    }
  `;

  it('natural order, and by a key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'natural', fr: 'c' } },
      { output: { id: '1', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'byKey', fr: 'c' } },
      { output: { id: '2', re: ['a', 'd', 'bb', 'cc'], ty: ['%t', 'List', ['Text', 'Text', 'Text', 'Text']], to: 'c' } },
    );
  });

  it('by a comparator, written or referenced', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'descending', fr: 'c' } },
      { output: { id: '1', re: [5, 4, 3, 1, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'byRef', fr: 'c' } },
      { output: { id: '2', re: [9, 4, 2], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it("by a function param's or a local function's name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byParam', fr: 'c' } },
      { output: { id: '1', re: [4, 5], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'byLocal', fr: 'c' } },
      { output: { id: '2', re: ['a', 'cc', 'bbb'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' } },
    );
  });

  it("by a lambda's local function, by its name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', fr: 'c' } },
      { output: { id: '1', re: ['a', 'ccc'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });

  it('stable: equal ones keep their order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'stable', fr: 'c' } },
      { output: { id: '1', re: ['a1', 'a2', 'b2', 'b1'], ty: ['%t', 'List', ['Text', 'Text', 'Text', 'Text']], to: 'c' } },
    );
  });
});

describe('List.sort by a function — compile errors', () => {
  it('a function of three params', () => {
    expect(() => compileSource(`
      @g = () -> {
        xs List[Integer] = [1]
        v List[Integer] = List.sort(xs) (a Integer, b Integer, c Integer) -> { a > b }
        return v
      }
    `)).toThrow("'sort''s function takes one value (a key) or two (whether the first sorts before the second)");
  });

  it('a function param of three values, by its name', () => {
    expect(() => compileSource(`
      g = (c (Integer, Integer, Integer) -> (Boolean)) -> List.sort([1], &c)
      @h = { return g((a Integer, b Integer, k Integer) -> a > b) }
    `)).toThrow("'sort''s function takes one value (a key) or two (whether the first sorts before the second)");
  });

  it('a name no function in scope has', () => {
    expect(() => compileSource(`
      @g = (n Integer) -> List.sort([n], &nope)
    `)).toThrow("'nope' is not defined");
  });
});
