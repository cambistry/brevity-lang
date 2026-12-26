import { compileTree } from '../helpers.js';

describe('a value bound again at file level — compile errors', () => {
  it('a value of another type', () => {
    expect(() => compileTree(`
      g = 5
      g = "a"
      @g = () -> g
    `)).toThrow("Cannot bind 'g' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });
});
