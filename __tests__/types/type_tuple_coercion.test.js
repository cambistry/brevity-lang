import { expectBehavior, compileSource } from '../helpers.js';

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

describe('a tuple is no term — compile errors', () => {
  it('a tuple bound to a name of a term', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p Point = (1, 2)
        return result: 1
      }
    `)).toThrow("Cannot bind 'p Point' to a value that is (Integer, Integer)");
  });

  it('values bound to a name of a term', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p Point = 1, 2
        return result: 1
      }
    `)).toThrow("Cannot bind 'p Point' to a value that is (Integer, Integer)");
  });

  it('a tuple bound to a name of a union', () => {
    expect(() => compileSource(`
      @go = {
        x Integer | null = (1, 2)
        return result: 1
      }
    `)).toThrow("Cannot bind 'x Integer | null' to a value that is (Integer, Integer)");
  });
});
