import { expectBehavior } from '../helpers.js';

// A file binding given no type takes its value's, as a body's bind does
// (notes/untyped-binds-take-their-value-s-type-2026-12-02.md): a List's element read from it is of
// the List's type, a later binding reads it so, and a tuple of function values bound there is
// destructured into names of each one's type.
describe('a file binding given no type', () => {
  const script = `
    plain = Text.split("a b", " ")
    words = List.size(plain)
    dbl = (x Integer) -> x * 2
    inc = (x Integer) -> x + 1
    pairFile = (&dbl, &inc)
    @at = (i Integer) -> {
      r = List.at(plain, i) ?? "?"
      return :r
    }
    @count = { return words }
    @pair = (n Integer) -> {
      a, b = pairFile
      return a(n) + b(n)
    }
  `;

  it("is of its value's type, read, read by a later binding, and destructured", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { at: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { r: 'b' }, ty: { r: 'Text' }, to: 'c' } },
      { input: { id: '2', op: { at: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { r: '?' }, ty: { r: 'Text' }, to: 'c' } },
      { input: { id: '3', op: 'count', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { pair: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
