import { expectBehavior } from '../helpers.js';

// A tuple of one positional value and no named part is that value on the wire: a reply's one
// value, a declared type of one positional field, each with its tag alone in `ty`. An op's one arg
// is its call object's value, its `ty` reduced: `{ inc: 5 }` with `ty: 'Integer'`. An array `op`
// (`[5, 'inc']`), or one tag in brackets, is refused. A List always carries its List tag, so `5` with
// one is a List of one, and `[]` with one an empty List; with no tag alone, `[]` is the tuple of
// nothing. See notes/plover-one-slot-tuple-2026-12-09.md, notes/plover-one-slot-inside-2026-12-10.md,
// notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md.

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

  it('a lone arg travels bare in its call object, and the reply\'s one value bare, each tag alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inc: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('an array op, or a lone arg\'s tag in brackets, is refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [5, 'inc'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { inc: 'bad_op' }, to: 'c' } },
      { input: { id: '2', op: { inc: 5 }, ty: ['Integer'], fr: 'c' } },
      { output: { id: '2', ex: { inc: 'bad_op' }, to: 'c' } },
    );
  });

  it('a List of one, by its List tag, is a lone arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { first: 5 }, ty: ['%t', 'List', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a type of one positional field travels as that field\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: 'bo' }, ty: ':Name', fr: 'c' } },
      { output: { id: '1', re: 'bo', ty: ':Name', to: 'c' } },
      { input: { id: '2', op: 'name', fr: 'c' } },
      { output: { id: '2', re: 'ann', ty: ':Name', to: 'c' } },
      { input: { id: '3', op: 'full', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ':Bag', to: 'c' } },
    );
  });

  it('one empty List is `[]`, its tag alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty', fr: 'c' } },
      { output: { id: '1', re: [], ty: ':Bag', to: 'c' } },
      { input: { id: '2', op: 'none', fr: 'c' } },
      { output: { id: '2', re: [], ty: ['%t', 'List'], to: 'c' } },
      { input: { id: '3', op: { first: [] }, ty: ['%t', 'List'], fr: 'c' } },
      { output: { id: '3', re: null, ty: 'null', to: 'c' } },
    );
  });
});
