import { compileTree, printContract } from '../helpers.js';

// A file's cell typed as a dependency's instance holds a remote actor, by its type, however its
// value is written: made there (`s = Service()`) or bound from another (`held Service = s`). A
// cell of another type doesn't (src/remote_cells.js).
describe("a file's cell holding a remote actor", () => {
  const remotes = [{ path: '/service', params: '()', service: { public: { n: [{ re: ['Integer'], writes: false }] } } }];
  const tree = compileTree(`
    use Service = "/service"
    s = Service()
    held Service = s
    k *Integer = 1
    @n = { held.n() + k }
  `, { remotes });

  it('is marked by its type', () => {
    expect(tree.actors[0].stateVarDecls.map(printContract)).toEqual([
      's tagged "/service", holding a remote actor',
      'held tagged "/service", holding a remote actor',
      'k tagged "Integer"',
    ]);
  });
});
