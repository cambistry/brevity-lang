import { expectBehavior } from '../helpers.js';

// A tuple's tag on the wire is its shape, never a name (notes/tuple-2026-12-06.md): its entries'
// tags, always a list, the named ones' a map last, so it is never taken for an arg list's named
// tags. A tuple's slot holds no tuple (notes/tuples-don-t-nest-2026-12-24.md): a tuple goes out
// whole, as a reply.
describe('a tuple\'s tag', () => {
  const script = `
    @held = (k Integer) -> {
      ...o = (k, b: "x")
      return o
    }
    @maybe = (k Integer) -> {
      ...o = if (k > 0) (k, b: "x") else (0, b: "y")
      return o
    }
    @named = { return (a: 1) }
  `;

  it('held, from a branch, of names alone: its shape', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { held: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [4, { b: 'x' }], ty: ['Integer', { b: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { maybe: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [4, { b: 'x' }], ty: ['Integer', { b: 'Text' }], to: 'c' } },
      { input: { id: '3', op: 'named', fr: 'c' } },
      { output: { id: '3', re: { a: 1 }, ty: { a: 'Integer' }, to: 'c' } },
    );
  });
});
