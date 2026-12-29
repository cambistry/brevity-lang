import { compileTree, functionIn } from '../helpers.js';

// A plain value's spread is the value (notes/several-values-take-the-spread-2026-12-28.md): a
// positional one, in parens and in a reply. A List's would be a shape known only as it runs
// (notes/tuple-is-a-form-2026-12-07.md).
describe("a plain value's spread", () => {
  const tree = compileTree(`
    @parens = (n Integer) -> {
      ...b = (...n, z: 3)
      return ...b
    }
    @reply = (n Integer) -> { return ...n, z: 3 }
    @either = (t Text | null) -> {
      ...b = (...t, z: 3)
      return ...b
    }
  `);
  const fields = (name) => functionIn(tree, name).body.find(s => s.type === 'Reply').fields
    .map(f => `${f.positional ? '' : `${f.key}: `}${JSON.stringify((f.expr ?? f.value).ty)}`);

  it('is the value, a positional one, in parens and in a reply', () => {
    expect(fields('@parens')).toEqual(['"Integer"', 'z: "Integer"']);
    expect(fields('@reply')).toEqual(['"Integer"', 'z: "Integer"']);
  });

  it('of a union of plain types, the same', () => {
    expect(fields('@either')).toEqual(['["%or","Text",null]', 'z: "Integer"']);
  });
});

describe("a List's spread into a tuple — compile errors", () => {
  it('is its length, known only as it runs', () => {
    expect(() => compileTree(`@f = (xs List[Integer]) -> { ...b = (...xs, z: 3); return ...b }`)).toThrow("'...xs' spreads a List, whose length is known only as it runs");
  });
});
