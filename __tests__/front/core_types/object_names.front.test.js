import { compileTree } from '../helpers.js';

describe('a tuple\'s names, unique', () => {
  it('a tuple naming a field twice', () => {
    expect(() => compileTree(`
      @f = {
        ...o = (a: 1, a: 2)
        return ...o
      }
    `)).toThrow("'a' is named twice in a tuple");
  });

  it('a reply naming a field twice', () => {
    expect(() => compileTree('@f = { return a: 1, a: 2 }')).toThrow("'a' is named twice in a reply");
  });

  it('a construction or call naming an arg twice', () => {
    expect(() => compileTree(`
      term P(x: Integer)
      @f = {
        p P = P(x: 1, x: 2)
        return p
      }
    `)).toThrow("'x' is named twice");
  });
});
