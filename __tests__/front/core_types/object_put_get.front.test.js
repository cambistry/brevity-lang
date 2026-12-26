import { compileTree } from '../helpers.js';

describe('a tuple has no computed key — compile errors', () => {
  it('Tuple names nothing: no put or get', () => {
    expect(() => compileTree(`
      @f = (k Text) -> {
        ...o = (a: 1)
        p = Tuple.put(o, k, 2)
        return ...p
      }
    `)).toThrow("'Tuple' is not defined");
  });
});
