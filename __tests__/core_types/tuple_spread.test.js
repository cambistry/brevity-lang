import { expectBehavior, compileSource } from '../helpers.js';

// A changed tuple is built with a spread wherever parens build one, and taken apart with a
// named rest (notes/tuple-is-a-form-2026-12-07.md): `(...a, z: 3)` adds or replaces a field,
// `(...a, ...b)` merges, positionals concatenating in order, a name given twice takes the last, and `:k, ...rest = a` binds all of
// `a` but `k`, positionals included.
describe('spread and rest build a changed tuple', () => {
  const script = `
    pair = (n Integer) -> {
      return n, k: 1, j: 2
    }
    total = (t (x: Integer, y: Integer, z: Integer)) -> {
      x: x, y: y, z: z = t
      return x + y + z
    }
    @built = (n Integer) -> {
      a (x: Integer, y: Integer) = (x: n, y: 2)
      d (w: Integer) = (w: 7)
      b = (...a, z: 3)
      c = (...a, ...d)
      e = (...a, x: 9)
      p (Integer, k: Integer) = (n, k: 2)
      q (Integer, j: Integer) = (3, j: 4)
      f = (...p, ...q)
      return b: b, c: c, e: e, f: f
    }
    @placed = (n Integer) -> {
      a (x: Integer, y: Integer) = (x: n, y: 2)
      xs List[(x: Integer, y: Integer, z: Integer)] = [(...a, z: 1)]
      return sum: total((...a, z: 3)), xs: xs
    }
    @rest = (n Integer) -> {
      a (Integer, Integer, k: Integer, j: Integer) = (n, 2, k: 3, j: 4)
      :k, ...named = a
      p, ...after = a
      :j, ...replied = pair(n)
      copy = (...a)
      return k: k, named: named, p: p, after: after, replied: replied, copy: copy
    }
  `;

  it('a spread in a bind: added, merged, positionals concatenated, the last name winning', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'built'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ b: { x: 5, y: 2, z: 3 }, c: { x: 5, y: 2, w: 7 }, e: { x: 9, y: 2 }, f: [5, 3, { j: 4, k: 2 }] }], ty: [{ b: [{ x: 'Integer', y: 'Integer', z: 'Integer' }], c: [{ x: 'Integer', y: 'Integer', w: 'Integer' }], e: [{ x: 'Integer', y: 'Integer' }], f: ['Integer', 'Integer', { j: 'Integer', k: 'Integer' }] }], to: 'c' } },
    );
  });

  it('a spread in an argument and a list element', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[5], 'placed'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [{ sum: 10, xs: [{ x: 5, y: 2, z: 1 }] }], ty: [{ sum: 'Integer', xs: ['%t', 'List', [[{ x: 'Integer', y: 'Integer', z: 'Integer' }]]] }], to: 'c' } },
    );
  });

  it('a named rest, of a value or a call\'s reply, and a copy', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[5], 'rest'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [{ k: 3, named: [5, 2, { j: 4 }], p: 5, after: [2, { k: 3, j: 4 }], replied: [5, { k: 1 }], copy: [5, 2, { k: 3, j: 4 }] }], ty: [{ k: 'Integer', named: ['Integer', 'Integer', { j: 'Integer' }], p: 'Integer', after: ['Integer', { k: 'Integer', j: 'Integer' }], replied: ['Integer', { k: 'Integer' }], copy: ['Integer', 'Integer', { k: 'Integer', j: 'Integer' }] }], to: 'c' } },
    );
  });
});

// Only a tuple spreads: a value of a core type that isn't a collection has no parts, and a List's
// length is known only as it runs (notes/tuple-is-a-form-2026-12-07.md).
describe('a spread of anything but a tuple — compile errors', () => {
  it('in parens', () => {
    expect(() => compileSource(`@f = (n Integer) -> { b = (...n, z: 3); return b }`)).toThrow("'...n' spreads a value of Integer, which has no parts");
  });

  it('in a reply', () => {
    expect(() => compileSource(`@f = (n Integer) -> { return ...n, z: 3 }`)).toThrow("'...n' spreads a value of Integer, which has no parts");
  });

  it('of a List', () => {
    expect(() => compileSource(`@f = (xs List[Integer]) -> { b = (...xs, z: 3); return b }`)).toThrow("'...xs' spreads a List, whose length is known only as it runs");
  });

  it('of a union of such types', () => {
    expect(() => compileSource(`@f = (t Text | null) -> { b = (...t, z: 3); return b }`)).toThrow("'...t' spreads a value of Text | null, which has no parts");
  });
});
