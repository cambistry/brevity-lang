import { expectBehavior } from '../helpers.js';

// A class given a cell of the file's subscribes to it: a private cell (`n`) as well as
// a published one (`@m`). Passing the cell grants the subscription; the class hears
// each write. The handle names the cell by its wire label, `~n` or `m`.

describe('a class subscribes to a cell passed to it', () => {
  const script = `
    n *Integer = 0
    @m *Integer = 0
    Reader = *(P: *Integer) -> {
      seen *Integer = 0
      sub P, (v Integer) -> { seen <- v }
      @seen = { return seen }
    }
    r = Reader(P: n)
    q = Reader(P: @m)
    @look = { x Integer = r.seen(); return x }
    @lookM = { x Integer = q.seen(); return x }
    @bump! = { n <- n + 1 }
    @bumpM! = { @m <- @m + 1 }
    holder *Reader = Reader(P: @m)
    @make! = { *holder <- Reader(P: n) }
    @lookHolder = { x Integer = holder.seen(); return x }
  `;

  it('a private cell: the class hears a write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'look', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a published cell, the same', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bumpM!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'lookM', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a class built in a handler hears a private cell too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'make!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'bump!', from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: 'lookHolder', from: 'c' } },
      { output: { id: '3', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
});
