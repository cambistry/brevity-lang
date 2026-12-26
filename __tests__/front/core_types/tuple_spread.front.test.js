import { compileTree } from '../helpers.js';

// Only a tuple spreads: a value of a core type that isn't a collection has no parts, and a List's
// length is known only as it runs (notes/tuple-is-a-form-2026-12-07.md).
describe('a spread of anything but a tuple — compile errors', () => {
  it('in parens', () => {
    expect(() => compileTree(`@f = (n Integer) -> { ...b = (...n, z: 3); return b }`)).toThrow("'...n' spreads a value of Integer, which has no parts");
  });

  it('in a reply', () => {
    expect(() => compileTree(`@f = (n Integer) -> { return ...n, z: 3 }`)).toThrow("'...n' spreads a value of Integer, which has no parts");
  });

  it('of a List', () => {
    expect(() => compileTree(`@f = (xs List[Integer]) -> { ...b = (...xs, z: 3); return b }`)).toThrow("'...xs' spreads a List, whose length is known only as it runs");
  });

  it('of a union of such types', () => {
    expect(() => compileTree(`@f = (t Text | null) -> { ...b = (...t, z: 3); return b }`)).toThrow("'...t' spreads a value of Text | null, which has no parts");
  });
});
