import { expectBehavior } from '../helpers.js';

// A tuple built and replied whole replies its entries, tagged by its shape, as a returned
// tuple does (notes/session-2026-10-29-return-object-spreads.md). Bound to a name, the name holds
// the tuple (notes/tuple-is-a-form-2026-12-07.md).
describe('a tuple built in a reply', () => {
  const script = `
    @f = (k Integer) -> (k, b: k + 1)
    @g = (k Integer) -> {
      ...o = (k, b: k + 1)
      ...o
    }
  `;

  it('built in the reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { f: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [4, { b: 5 }], ty: ['Integer', { b: 'Integer' }], to: 'c' } },
    );
  });

  it('bound to a name', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { g: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [4, { b: 5 }], ty: ['Integer', { b: 'Integer' }], to: 'c' } },
    );
  });
});
