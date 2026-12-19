import { expectBehavior } from '../helpers.js';

// A List function's braced function: its binds, then its value, by its last line or by a
// `return` (a filter's ends in its test). Each is generated as a body's lines are.

describe('a List function\'s braced function, a bind before its value', () => {
  const script = `
    @mapped = {
      ys List[Text] = List.map(["p", "q"], (a Text) -> {
        t Text = a
        return t
      })
      return ys
    }
    @kept = {
      ys List[Text] = List.filter(["a", "", "b"]) (x Text) -> {
        ok Boolean = x != ""
        ok
      }
      return ys
    }
    @summed = {
      r Integer = reduce(0, [1, 2, 3]) (acc Integer, x Integer) -> {
        s Integer = acc + x
        return s
      }
      return r
    }
    @byKey = {
      ys List[Integer] = List.sort([3, 1, 2]) (x Integer) -> {
        k Integer = 0 - x
        return k
      }
      return ys
    }
    @byComparator = {
      ys List[Integer] = List.sort([3, 1, 2]) (a Integer, b Integer) -> {
        up Boolean = a < b
        return up
      }
      return ys
    }
  `;

  it('a map, a filter, a reduce, a sort by a key and by a comparator', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', fr: 'c' } },
      { output: { id: '1', re: ['p', 'q'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: 'kept', fr: 'c' } },
      { output: { id: '2', re: ['a', 'b'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '3', op: 'summed', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'byKey', fr: 'c' } },
      { output: { id: '4', re: [3, 2, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: 'byComparator', fr: 'c' } },
      { output: { id: '5', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });
});
