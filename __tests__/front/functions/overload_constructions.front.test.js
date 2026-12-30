import { compileTree, functionIn, printContract } from '../helpers.js';

// An overload a function binds is lifted out of it, its captures kept in the actor's cells. Each
// value of it is a construction, keeping those cells' values; each clause reads them from the
// construction a call reached it by.
describe('an overload whose captures are in cells', () => {
  const tree = compileTree(`
    @make = (n Integer) -> {
      g = (x Integer) -> x + n
      g << (t Text) -> n
      return &g
    }
    @plain = {
      g = (x Integer) -> x
      g << (t Text) -> 0
      return &g
    }
  `);
  const clauses = tree.actors[0].functions.filter(f => /^__clauses/.test(f.name));
  const find = (node, test) => {
    if (!node || typeof node !== 'object') return [];
    const here = test(node) ? [node] : [];
    return here.concat(Object.entries(node).filter(([k]) => k !== 'loc').flatMap(([, v]) => find(v, test)));
  };

  it('is a construction as a value, keeping their values', () => {
    expect(find(functionIn(tree, '@make').body, n => n.type === 'FnAddress').map(printContract)).toEqual(['&__clauses0, made keeping __clauses0_n, at :make:@0']);
    expect(find(functionIn(tree, '@plain').body, n => n.type === 'FnAddress').map(printContract)).toEqual(['&__clauses1, at :plain:@0']);
  });

  it("has clauses that read its construction's", () => {
    expect(clauses.map(f => `${f.name} ${f.constructedCells ? f.constructedCells.join(', ') : 'none'}`)).toEqual(['__clauses0 __clauses0_n', '__clauses0 __clauses0_n', '__clauses1 none', '__clauses1 none']);
    expect(find(clauses, n => n.type === 'Identifier' && n.fromConstruction).map(printContract)).toEqual(["__clauses0_n, its construction's", "__clauses0_n, its construction's"]);
  });

  // Decided once, in the front end (src/captures.js): each target answers these only at a construction's path.
  it('answers only at a construction of it, at its arm, where its value is one', () => {
    expect(tree.arms.filter(r => r.fn.construction).map(r => `${r.at} ${r.op}`)).toEqual([':make:@0 ~__clauses0']);
    expect(clauses.map(f => `${f.name} ${!!f.construction}`)).toEqual(['__clauses0 true', '__clauses0 true', '__clauses1 false', '__clauses1 false']);
  });
});
