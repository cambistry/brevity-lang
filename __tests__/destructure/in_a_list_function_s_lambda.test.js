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
