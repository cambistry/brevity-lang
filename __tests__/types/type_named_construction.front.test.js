import { extract } from '../../index.js';

// Named / mixed construction. Positional args fill a type's positional fields
// in order; named args fill its named fields by name, in any order
// (notes/positional-type-fields-2026-11-26.md):
//
//   term Point(x: Integer, y: Integer)
//   Point(x: 1, y: 2)    — named (order-independent)
//
//   term Pt(Integer, y: Integer)
//   Pt(1, y: 2)          — mixed
//
// Neither reaches the other's fields. Named filling works for several fields
// at once and interoperates with optional (`?`) fields.

// ─────────────────────────────────────────────────────────────────────────────
// Parser: how named / mixed args land in the TypeConstruction node
// ─────────────────────────────────────────────────────────────────────────────

describe('named construction — parser', () => {
  const firstConstruction = (ast) => {
    let found = null;
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === 'TypeConstruction') found ??= n;
      for (const k of Object.keys(n)) if (k !== 'type') walk(n[k]);
    };
    walk(ast);
    return found;
  };

  it('all-named args collect into a single trailing NamedArgsBag', () => {
    const { ast } = extract(`
      term Point(x: Integer, y: Integer)
      @go = { p = Point(x: 1, y: 2)
        return r: 1 }
    `);
    const c = firstConstruction(ast);
    expect(c.typeName).toBe('Point');
    const bag = c.args.find(a => a.type === 'NamedArgsBag');
    expect(bag).toBeTruthy();
    expect(Object.keys(bag.fields)).toEqual(['x', 'y']);
    expect(c.args.filter(a => a.type !== 'NamedArgsBag')).toHaveLength(0);
  });

  it('mixed args keep positional expressions ahead of the NamedArgsBag', () => {
    const { ast } = extract(`
      term Point(Integer, y: Integer)
      @go = { p = Point(1, y: 2)
        return r: 1 }
    `);
    const c = firstConstruction(ast);
    const positional = c.args.filter(a => a.type !== 'NamedArgsBag');
    const bag = c.args.find(a => a.type === 'NamedArgsBag');
    expect(positional).toHaveLength(1);
    expect(positional[0].type).toBe('IntLiteral');
    expect(Object.keys(bag.fields)).toEqual(['y']);
  });
});
