import { expectBehavior } from '../helpers.js';

// A tuple bound to a name of `Anything` is one value of it, its layout with it
// (src/slot_tags.js `TupleAsValue`): replied, it goes out whole, tagged by its shape
// (notes/tuples-don-t-nest-2026-12-24.md). Held, or from either branch of an `if`, an expression's
// or a body's last line; a branch giving a value of its own is that value.
describe('a tuple in an Anything slot', () => {
  const script = `
    @held = {
      ...t = (1, k: "a")
      x Anything = t
      return x
    }
    @branch = (c Boolean) -> {
      x Anything = if (c) (1, k: "b") else 3
      return x
    }
    @body = (c Boolean) -> {
      x Anything = if (c) {
        y = 2
        (y, k: "c")
      } else "s"
      return x
    }
  `;

  it('goes out whole, by its shape; a branch of a value of its own, that value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'held', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { branch: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [1, { k: 'b' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '3', op: { branch: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { body: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [2, { k: 'c' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '5', op: { body: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '5', re: 's', ty: 'Text', to: 'c' } },
    );
  });
});
