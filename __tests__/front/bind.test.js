import { compileTree, functionIn, printContract } from './helpers.js';

// A bind is one node, `Assign`: its type always set once the checks have run, and `declared`
// when its type is the declaration its value is checked against, the one written.
describe('a bind', () => {
  it('is typed in the lowered tree, declared only where its type is written', () => {
    const tree = compileTree(`
      Box = () -> *{
        @n = { return 1 }
      }
      @go = {
        n Integer = 1
        m = 2
        t = "a"
        f = (x Integer) -> x + 1
        b = Box()
        m = 3
        return n + m + f(1) + b.n(), t
      }
    `);
    const written = new Set(['n', 'm', 't', 'f', 'b']);
    expect(functionIn(tree, '@go').body.filter(s => s.type === 'Assign' && written.has(s.name)).map(printContract)).toEqual([
      'n Integer declared',
      'm Integer',
      't Text',
      'f (Integer) -> (Integer)',
      'b Box',
      'm Integer',
    ]);
  });

  it('at file level, is typed, declared only where its type is written', () => {
    const tree = compileTree(`
      g = 5
      h Integer = 6
      @go = () -> g + h
    `);
    expect(tree.actors.find(a => a.name === null).constructorBody.map(printContract)).toEqual([
      'g Integer',
      'h Integer declared',
    ]);
  });

  it('is refused by the printer where a node kind has no contract', () => {
    expect(() => printContract({ type: 'Reply' })).toThrow("no contract for a Reply");
  });
});
