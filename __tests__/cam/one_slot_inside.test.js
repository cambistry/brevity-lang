import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// Inside a runtime as on the wire, a call's args and a reply of one value are that value: a call on
// an instance and its reply, a class's function, a lambda. A `ty` reduces `[T]` to `T`. Its
// type says what an array is, so a List of one, or an empty List, is never taken for a tuple. An
// array `op`, args of none or of one in brackets, a call object of two keys, or a one-slot tag in
// brackets is refused, an instance's op as the file's. See notes/plover-one-slot-inside-2026-12-10.md
// and notes/plover-op-call-object-2026-12-15.md.

describe('a one-slot tuple inside a program', () => {
  const script = `
    @Box = (n Integer) -> *{
      @add = (k Integer) -> n + k
      @first = (xs List[Integer]) : Integer? -> List.first(xs)
      @wrap = (k Integer) -> [k]
      @none = () -> {
        v List[Integer] = []
        return v
      }
    }
    K = () -> *{
      twice = (k Integer) -> k * 2
      @run = (k Integer) -> twice(k)
    }

    @viaInstance = (k Integer) -> {
      b = @Box(1)
      return b.add(k)
    }
    @listOfOne = {
      b = @Box(1)
      return b.first([7])
    }
    @wrapped = (k Integer) -> {
      b = @Box(1)
      return b.wrap(k)
    }
    @empty = {
      b = @Box(1)
      return b.none()
    }
    @inClass = (k Integer) -> {
      kk = K()
      return kk.run(k)
    }
    @lambda = (k Integer) -> {
      f = (x Integer) -> [x]
      return f(k)
    }
  `;

  it('an instance\'s call of one arg replies its one value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaInstance: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a List of one passed to an instance is a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listOfOne', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a List of one replied by an instance is a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { wrapped: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: ['%t', 'List', 'Integer'], to: 'c' } },
    );
  });

  it('an empty List replied by an instance is an empty List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty', fr: 'c' } },
      { output: { id: '1', re: [], ty: ['%t', 'List'], to: 'c' } },
    );
  });

  it('a class\'s function of one arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inClass: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda of one arg replying a List of one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lambda: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: ['%t', 'List', 'Integer'], to: 'c' } },
    );
  });

  it('an instance\'s op takes one arg bare and its tag bare, and refuses an array op, args of none or one in brackets, two keys, or one tag in brackets', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '2', op: { add: 2 }, ty: 'Integer', to: ':Box:1', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':Box:1' } },
      { input: { id: '3', op: [2, 'add'], ty: 'Integer', to: ':Box:1', fr: 'c' } },
      { output: { id: '3', ex: { add: 'bad_op' }, to: 'c', fr: ':Box:1' } },
      { input: { id: '4', op: { add: 2 }, ty: ['Integer'], to: ':Box:1', fr: 'c' } },
      { output: { id: '4', ex: { add: 'bad_op' }, to: 'c', fr: ':Box:1' } },
      { input: { id: '5', op: { first: 7 }, ty: ['%t', 'List', 'Integer'], to: ':Box:1', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c', fr: ':Box:1' } },
      { input: { id: '6', op: { first: [7, 8] }, ty: ['%t', 'List', ['Integer', 'Integer']], to: ':Box:1', fr: 'c' } },
      { output: { id: '6', re: 7, ty: 'Integer', to: 'c', fr: ':Box:1' } },
      { input: { id: '7', op: { none: [] }, to: ':Box:1', fr: 'c' } },
      { output: { id: '7', ex: { none: 'op_no_args' }, to: 'c', fr: ':Box:1' } },
      { input: { id: '8', op: { add: [2] }, ty: 'Integer', to: ':Box:1', fr: 'c' } },
      { output: { id: '8', ex: { add: 'op_one_bracketed' }, to: 'c', fr: ':Box:1' } },
      { input: { id: '9', op: { add: 2, first: 7 }, ty: 'Integer', to: ':Box:1', fr: 'c' } },
      { output: { id: '9', ex: { op: 'op_keys' }, to: 'c', fr: ':Box:1' } },
    );
  });
});
