import { expectBehavior } from '../helpers.js';

// An Object built and replied whole replies its entries, tagged by its shape, as a returned
// Object does (notes/session-2026-10-29-return-object-spreads.md). Bound to a name with no type,
// it gives that name its one positional value (__tests__/core_types/structure_literal.test.js).
describe('an Object built in a reply', () => {
  const script = `
    @f = (k Integer) -> Object(k, b: k + 1)
    @g = (k Integer) -> {
      o = Object(k, b: k + 1)
      o
    }
    @h = (k Integer) -> {
      o Object = Object(k, b: "x")
      return o
    }
  `;

  it('built in the reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'f'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [4, { b: 5 }], ty: ['Integer', { b: 'Integer' }], to: 'c' } },
    );
  });

  it('bound to a name: its one positional value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[4], 'g'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('bound as an Object', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[4], 'h'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [4, { b: 'x' }], ty: ['Integer', { b: 'Text' }], to: 'c' } },
    );
  });
});
