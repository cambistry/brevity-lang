import { compileTree, functionIn } from '../helpers.js';

// A cell of the file granted to another file's function (`Svc.inc!(*a)`, the grant in a member
// call's arg) goes as its address (src/entry_grants.js), as to a function of the file's own.
describe('a cell granted to another file', () => {
  const tree = compileTree(`
    use Svc = "./svc" as { inc! (*Integer) => () }
    a *Integer = 0
    @cell! = { Svc.inc!(*a) }
  `);

  it('is its address', () => {
    const arg = functionIn(tree, '@cell!').body[0].expr.args[0].expr;
    expect(arg).toEqual(expect.objectContaining({ type: 'CellAddress', name: 'a' }));
  });
});
