import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A body after params follows its arrow: `(params) -> { body }`, `(params) -> *{ body }`,
// or lineal, `(params) -->`. `(params) { body }` is no form. A function of no params
// writes `{ body }` or `() -> { body }`, one AST; a class of none `*{ body }` or
// `() -> *{ body }`.
// ═══════════════════════════════════════════════════════════════════════════════

describe('no params: the braced body and the arrow give one AST', () => {
  it('private function', () => {
    expect(JSON.stringify(extract('f = () -> { 5 }\n').ast)).toBe(JSON.stringify(extract('f = { 5 }\n').ast));
  });

  it('public handler', () => {
    expect(JSON.stringify(extract('@g = () -> { return 1 }\n').ast)).toBe(JSON.stringify(extract('@g = { return 1 }\n').ast));
  });

  it('class', () => {
    expect(JSON.stringify(extract('C = () -> *{ @get = () -> 1 }\n').ast)).toBe(JSON.stringify(extract('C = () -> actor { @get = () -> 1 }\n').ast));
  });
});

// Several bare params, `a, b -> …`, untyped, where nothing to the left owns the
// comma: right of `=`, or a line of its own in a multi-line list. Elsewhere the
// params take parens (notes/clause-lists-2026-11-25.md, "Arrow params"). A function
// bound to a name has its params written (notes/every-name-is-typed-2026-12-08.md), so
// right of `=` they're refused.
describe('several bare params', () => {
  it('a line of its own in a multi-line list is one function', () => {
    expect(JSON.stringify(extract(`
      @g = () -> {
        fs = [
          a, b -> a + b
        ]
        return 1
      }
    `).ast.actors[0].functions[0].body[0].value, (k, v) => (k === 'loc' ? undefined : v))).toBe(JSON.stringify(extract(`
      @g = () -> {
        fs = [(a, b) -> a + b]
        return 1
      }
    `).ast.actors[0].functions[0].body[0].value, (k, v) => (k === 'loc' ? undefined : v)));
  });
});
