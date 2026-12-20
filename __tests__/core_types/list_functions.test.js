import { expectBehavior, compileSource } from '../helpers.js';

// List's `map`, `filter`, `find`, `sum`, in the shape of `over`: the list, then the
// function, in the parens or as a trailing block. Destructured from List they're
// called by name.
describe('List.map, filter, find, sum', () => {
  const script = `
    :filter, :find, :map, :sum = List
    big = (n Integer) -> n > 2

    @mapped = () -> {
      xs List[Integer] = [1, 2, 3]
      v List[Integer] = List.map(xs) (x) -> { x * 10 }
      return v
    }
    @filtered = () -> {
      xs List[Integer] = [1, 2, 3, 4]
      v List[Integer] = filter(xs) (x) -> { x % 2 == 0 }
      return v
    }
    @byRef = () -> {
      xs List[Integer] = [1, 2, 3, 4]
      v List[Integer] = filter(xs, &big)
      return v
    }
    @viaCall = () -> {
      xs List[Integer] = [1, 2, 3, 4]
      v List[Integer] = filter(xs) (x) -> { big(x) }
      f Integer | null = find(xs) (x) -> { big(x) }
      return v: v, f: f
    }
    @found = (k Integer) -> {
      xs List[Integer] = [3, 8, 12]
      v Integer | null = find(xs) (x) -> { x > k }
      return v
    }
    @summed = () -> {
      xs List[Integer] = [1, 2, 3, 4]
      v Integer = sum(xs)
      return v
    }
    @inLambda = {
      f = () -> {
        g = (t Text) -> Text.size(t)
        v List[Integer] = List.map(["ccc", "a"], &g)
        return v
      }
      return f()
    }
    @tens = { List.map([1, 2]) (x) -> { x * 10 } }
    @pair = { [1, 2] }
    @viaOwn = { @tens }
    @ofCell = () -> {
      cells *List[Integer] = [5, 6]
      v Integer = sum(map(cells) (x) -> { x + 1 })
      return v
    }
  `;

  it("map by a lambda's local function, by its name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', fr: 'c' } },
      { output: { id: '1', re: [3, 1], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('map and filter, with a block and a reference', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', fr: 'c' } },
      { output: { id: '1', re: [10, 20, 30], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'filtered', fr: 'c' } },
      { output: { id: '2', re: [2, 4], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'byRef', fr: 'c' } },
      { output: { id: '3', re: [3, 4], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a block whose value is a call: the call\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCall', fr: 'c' } },
      { output: { id: '1', re: { v: [3, 4], f: 3 }, ty: { v: ['%t', 'List', ['Integer', 'Integer']], f: 'Integer' }, to: 'c' } },
    );
  });

  it('a map that is a function\'s value: its list', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tens', fr: 'c' } },
      { output: { id: '1', re: [10, 20], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'pair', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'viaOwn', fr: 'c' } },
      { output: { id: '3', re: [10, 20], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('find: the first match, or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { found: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { found: 20 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: null, ty: 'null', to: 'c' } },
    );
  });

  it('sum, of a value and of a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'summed', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'ofCell', fr: 'c' } },
      { output: { id: '2', re: 13, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('List.map, filter, find, sum — compile errors', () => {
  it('a map whose value is unused', () => {
    expect(() => compileSource(`
      @g = () -> {
        xs List[Integer] = [1, 2]
        List.map(xs) (x) -> { x + 1 }
        return 1
      }
    `)).toThrow("A 'map' whose value is unused: 'over' is the form for effects");
  });

  it('a map that is a silent function\'s last statement', () => {
    expect(() => compileSource(`
      @go. = { List.map([1, 2]) (x) -> { x + 1 } }
    `)).toThrow("A 'map' whose value is unused: 'over' is the form for effects");
  });

  it('sum takes no function', () => {
    expect(() => compileSource(`
      @g = () -> {
        xs List[Integer] = [1, 2]
        v Integer = List.sum(xs, &xs)
        return v
      }
    `)).toThrow("'sum' takes a list of numbers, and no function");
  });
});
