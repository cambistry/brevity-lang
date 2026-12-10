import { expectBehavior } from '../helpers.js';

// A tuple of one positional value and no named part is that value on the wire: an op's lone arg,
// a reply's one value, a declared type of one positional field, each with its tag alone in `ty`.
// In brackets it is malformed, and refused. A List always carries its List tag, so `[5]` with
// one is a List of one; `[]` is the tuple of nothing, so one empty List stays bracketed, `[[]]`.
// See notes/opre-one-slot-tuple-2026-12-09.md.

describe('a one-slot tuple travels as its value', () => {
  const script = `
    term Name(Text)
    term Bag(List[Integer])

    @inc = (n Integer) -> n + 1
    @first = (xs List[Integer]) : Integer? -> List.first(xs)
    @echo = (who Name) -> who
    @name = () -> Name("ann")
    @empty = () -> Bag([])
    @full = () -> Bag([1, 2])
    @none = () -> {
      v Anything = []
      return v
    }
  `;

  it('a lone arg and the reply\'s one value travel bare, each tag alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [5, 'inc'], ty: ['Integer'], from: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lone arg in brackets is refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'inc'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', ex: { inc: 'bad_op' }, to: 'c' } },
    );
  });

  it('a List of one, by its List tag, is a lone arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'first'], ty: [['%t', 'List', ['Integer']]], from: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a type of one positional field travels as that field\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: ['bo', 'echo'], ty: [':Name'], from: 'c' } },
      { output: { id: '1', re: 'bo', ty: ':Name', to: 'c' } },
      { input: { id: '2', op: 'name', from: 'c' } },
      { output: { id: '2', re: 'ann', ty: ':Name', to: 'c' } },
      { input: { id: '3', op: 'full', from: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ':Bag', to: 'c' } },
    );
  });

  it('one empty List stays bracketed: `[]` is the tuple of nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty', from: 'c' } },
      { output: { id: '1', re: [[]], ty: ':Bag', to: 'c' } },
      { input: { id: '2', op: 'none', from: 'c' } },
      { output: { id: '2', re: [[]], ty: [['%t', 'List', ['Anything']]], to: 'c' } },
      { input: { id: '3', op: [[[]], 'first'], ty: [[['%t', 'List', ['Integer']]]], from: 'c' } },
      { output: { id: '3', re: null, ty: 'null', to: 'c' } },
    );
  });
});
