import { extract } from '../../index.js';
import { validate } from '../../src/validate.js';

// A bind is one node, `Assign`: its type always set once the checks have run, and `declared`
// when it's the declaration its value is checked against, a type written.
describe('a bind', () => {
  it('is typed after the checks, declared where its type is written or a check gives it as written', () => {
    const { ast } = extract(`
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
    validate(ast, {});
    const binds = ast.actors[0].functions.find(f => f.name === '@go').body.filter(s => s.type === 'Assign');
    expect(binds.map(s => [s.name, s.typeNameEnc !== undefined, s.declared === true])).toEqual([
      ['n', true, true],
      ['m', true, false],
      ['t', true, false],
      ['f', true, false],
      // A held actor's bind the checks type from its value, as if written (src/validate.js typeBind).
      ['b', true, true],
      ['m', true, false],
    ]);
    expect(binds.map(s => s.typeNameEnc).filter(t => typeof t === 'string')).toEqual(['Integer', 'Integer', 'Text', ':~Box', 'Integer']);
  });

  it('at file level, is declared only where its type is written', () => {
    const { ast } = extract(`
      g = 5
      h Integer = 6
      @go = () -> g + h
    `);
    expect(ast.actors[0].constructorBody.filter(s => s.type === 'Assign').map(s => [s.name, s.declared === true])).toEqual([
      ['g', false],
      ['h', true],
    ]);
  });
});
