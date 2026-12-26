import { compileTree } from '../helpers.js';

describe('Tuple destructuring — compile errors', () => {
  it('a comma in a destructure is followed by a name', () => {
    expect(() => compileTree(`
      @go = (p Integer, q Integer) -> {
        ...args = p, q
        (a,) = args
        return result: a
      }
    `)).toThrow();
  });

  // \`Tuple\` names nothing: a tuple is described by its slots' types.
  it('Tuple is no type: a param written with it is refused', () => {
    expect(() => compileTree(`
      @go = (args Tuple) -> { return args }
    `)).toThrow();
  });
});
