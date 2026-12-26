import { compileTree } from '../helpers.js';

// A tuple's fields are named in the source; there is no asking it for a key computed at runtime
// (notes/tuple-is-a-form-2026-12-07.md).
describe('a tuple asked for a key — compile errors', () => {
  it('Tuple names nothing: no has', () => {
    expect(() => compileTree(`
      @f = (k Text) -> {
        ...o = (1, a: 1)
        h Boolean = Tuple.has(o, k)
        return h
      }
    `)).toThrow("'Tuple' is not defined");
  });
});
