import { expectBehavior } from '../helpers.js';

describe('protected labels — runtime', () => {
  const script = String.raw`
    \ a protected cell is set by $set to . ~name
    val *Integer = 0
    label *Text = ""
    @pub *Integer = 0

    \ $set to a token that isn't a cell

    @read2 = () -> @pub

    \ a protected function value is its ~label
    double = (n Integer) -> n * 2

    @twice = (n: Integer) -> {
      f = &double
      r Integer = f(n)
      return r
    }
  `;

  // On the wire, a protected (bare) label takes a leading `~`: cell `val` is
  // `~val`, function `helper` is op `~helper`. Only the actor itself sends to
  // one. A cell is set by the intrinsic `$set`, the cell named by the last token
  // of `to`. See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.

  it('a protected cell is set by $set to . ~name — from inside', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[5], '$set'], ty: [['Integer']], to: ':~val' }, from: 't' } },
      { output: { id: '1', re: ['#<:~val>'], ty: ['*Integer'], to: 't' } },
      { input: { id: '2', test: { get: '~val' }, from: 't' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 't' } },
    );
  });

  it('a protected cell is set by $set to . ~name — each cell by its own label', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [['hi'], '$set.'], ty: [['Text']], to: ':~label' }, from: 't' } },
      { input: { id: '2', test: { get: '~label' }, from: 't' } },
      { output: { id: '2', re: ['hi'], ty: ['Text'], to: 't' } },
      { input: { id: '3', test: { get: '~val' }, from: 't' } },
      { output: { id: '3', re: [0], ty: ['Integer'], to: 't' } },
    );
  });

  it('a protected cell is set by $set to . ~name — not from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], '$set'], ty: [['Integer']], to: ':~val', from: 'c' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 'c', from: ':~val' } },
      { input: { id: '2', test: { get: '~val' }, from: 't' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 't' } },
    );
  });

  it('a protected cell is set by $set to . ~name — a bare token is the public name, not the protected cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[5], '$set'], ty: [['Integer']], to: ':val' }, from: 't' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 't' } },
      { input: { id: '2', test: { get: '~val' }, from: 't' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 't' } },
    );
  });

  it('a protected cell is set by $set to . ~name — a public cell is set from outside by its bare name', async () => {
    await expectBehavior(script,
      { input: { op: [[3], '$set.'], ty: [['Integer']], to: ':pub', from: 'c' } },
      { input: { id: '1', op: 'pub', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  // `$set` applies to cells only. Aimed at anything else, it answers unhandled.

  it('$set to a token that isn\'t a cell — a name nothing has', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], '$set'], ty: [['Integer']], to: ':nope', from: 'c' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 'c', from: ':nope' } },
    );
  });

  it('$set to a token that isn\'t a cell — a function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], '$set'], ty: [['Integer']], to: ':read2', from: 'c' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 'c', from: ':read2' } },
      { input: { id: '2', op: 'read2', from: 'c' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 'c' } },
    );
  });

  // A function value is its label, so calling one is a send of `~double`.

  it('a protected function value is its ~label — called through the value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ n: 4 }], 'twice'], ty: [[{ n: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });
});

// Intrinsics are `$`, so `#set` and `@set` are ordinary names. Bare `set` is
// still the source keyword.
describe('a function named after an intrinsic', () => {
  it('a private #set is allowed', async () => {
    await expectBehavior(`
      #set = (n Integer) -> n + 1
    `,
      { input: { id: '1', test: { op: [[2], '#set'], ty: [['Integer']] }, from: 't' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 't' } },
    );
  });

  it('a public @set is op set, not $set', async () => {
    await expectBehavior(`
      @set = (n: Integer) -> n + 1
    `,
      { input: { id: '1', op: [[{ n: 2 }], 'set'], ty: [[{ n: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });
});
