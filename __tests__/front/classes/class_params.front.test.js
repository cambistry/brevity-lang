import { compileTree, functionIn, printContract } from '../helpers.js';

// A param of one of the file's classes takes an instance of the class or of any class made from
// it, through every generation: its family, the class first. A param of a class no class is made
// from has none (src/class_params.js).
describe("a class param's family", () => {
  const tree = compileTree(`
    D = (n Integer) -> *{ @a = { return n } }
    E = D ^ *{ @b = { return 2 } }
    F = E ^ *{ @c = { return 3 } }
    K = () -> *{ @k = { return 1 } }
    g = (y D) -> y.a()
    g << (n Integer) -> n
    h = (x E, k K) -> x.a() + k.k()
  `);
  const params = (name) => (functionIn(tree, name).params || []).map(printContract);

  it('is the class and those made from it', () => {
    expect([...params('g'), ...params('h')]).toEqual([
      'y tagged ":~D", of D or E or F',
      'x tagged ":~E", of E or F',
      'k tagged ":~K"',
    ]);
  });
});
