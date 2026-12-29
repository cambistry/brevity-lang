import { expectBehavior } from '../helpers.js';

// A file-level bind of a call is typed by the call's reply (notes/every-name-is-typed-2026-12-08.md),
// as a body's is: arithmetic reads it as that type.
describe('a file-level bind of a call, read in arithmetic', () => {
  const script = `
    sq = (x Integer) -> x * x
    r = sq(3)
    @arith = { return r + 1 }
  `;

  it('is its reply\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'arith', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
