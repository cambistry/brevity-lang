import { expectBehavior } from '../helpers.js';

// A destructure of a function's reply in a List function's lambda takes its values by position
// and by key, as a body's does: in a map and a filter.
describe("a destructure in a List function's lambda", () => {
  const script = `
    mixed = () -> (7, b: "y")
    pair = () -> (3, 4)
    @go = { List.map([1], (i Integer) -> {
      x, b: y = mixed()
      return x
    }) }
    @both = { List.map([1, 2], (i Integer) -> {
      x Integer, b: y Text = mixed()
      return "#{x + i}#{y}"
    }) }
    @twoPos = { List.map([1], (i Integer) -> {
      x Integer, y Integer = pair()
      return x * y
    }) }
    @filt = { List.filter([1, 2], (i Integer) -> {
      x, b: y = mixed()
      i < x - 5
    }) }
  `;

  it('takes the values by position and by key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: 7, ty: ['%t', 'List', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'both', fr: 'c' } },
      { output: { id: '2', re: ['8y', '9y'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '3', op: 'twoPos', fr: 'c' } },
      { output: { id: '3', re: 12, ty: ['%t', 'List', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'filt', fr: 'c' } },
      { output: { id: '4', re: 1, ty: ['%t', 'List', 'Integer'], to: 'c' } });
  });
});

// In a sort's function, by a comparator and by a key, and in a reduce's: typed, untyped, and by
// position and key.
describe("a destructure in a sort's or a reduce's function", () => {
  const script = `
    mixed = () -> (7, b: "y")
    pair = () -> (1, 2)
    @byComparator = {
      return List.sort([3, 1, 2]) (a Integer, c Integer) -> {
        x Integer, y Integer = pair()
        return a * x < c * x
      }
    }
    @byKey = {
      return List.sort([3, 1, 2]) (a Integer) -> {
        x, y = pair()
        return a * y
      }
    }
    @byKeyNamed = {
      return List.sort([3, 1, 2]) (a Integer) -> {
        x, b: y = mixed()
        return x - a
      }
    }
    @reduced = {
      v Integer = reduce 0, [1, 2, 3], (acc Integer, a Integer) -> {
        x, b: y = mixed()
        return acc + x + a
      }
      return v
    }
  `;

  it('takes the values by position and by key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byComparator', fr: 'c' } },
      { output: { id: '1', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'byKey', fr: 'c' } },
      { output: { id: '2', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'byKeyNamed', fr: 'c' } },
      { output: { id: '3', re: [3, 2, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '4', op: 'reduced', fr: 'c' } },
      { output: { id: '4', re: 27, ty: 'Integer', to: 'c' } });
  });
});
