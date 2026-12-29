import { compileTree, functionIn, printContract } from '../helpers.js';

// A destructure of a call's reply that rebinds a name reads its slot into a local first
// (src/as_check.js lowerDestructure): the local is typed by the slot, as a new name's is.
describe('a destructure rebinding a name from a reply', () => {
  const tree = compileTree(`
    g = () -> { return 3, 4 }
    @f = {
      b, c = 1, 2
      b, e = g()
      return b + c + e
    }
  `);
  const bind = (name) => functionIn(tree, '@f').body.find(s => s.type === 'Assign' && s.name === name);

  it('the rebound name reads a typed slot', () => {
    expect(`${printContract(bind('b'))}; reads ${printContract(bind('b').value.expr)} ${bind('b').value.expr.ty}`).toEqual('b Integer; reads asraw1_b Integer');
  });

  it('as a new name does', () => {
    expect(`${printContract(bind('e'))}; reads ${printContract(bind('e').value.expr)} ${bind('e').value.expr.ty}`).toEqual('e Integer; reads asraw2_e Integer');
  });
});
