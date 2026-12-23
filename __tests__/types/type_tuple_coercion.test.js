import { expectBehavior } from '../helpers.js';

// A term is its own type, not an alias for its shape (notes/term-declares-a-value-type-2026-12-08.md):
// a value of one is constructed, `Point(1, 2)`; a tuple of its shape is no Point.

describe('a term is constructed', () => {
  it('a value of a term, constructed, destructured through a spread', async () => {
    await expectBehavior(`
      term Point(Integer, Integer)
      @go = {
        p Point = Point(1, 2)
        (x, y) = ...p
        return result: y
      }
    `,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });
});

