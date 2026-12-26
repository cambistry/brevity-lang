import { compileTree } from '../helpers.js';

// A function taken from a List is the function or null: a guard rules null out, and the call is
// typed by the function's signature. An untyped bind of a List is a List, read by its index.
describe('a call of a function taken from a List', () => {
  it('is refused unguarded: it may be null', () => {
    expect(() => compileTree(`
      f = (x Integer) -> x * 2
      @called = (n Integer) -> {
        xs = [&f, &f]
        g = List.at(xs, 1)
        r Integer = g(n)
        return r
      }
    `)).toThrow("'g' may be null, so a call through it is guarded: 'if (g) { … }'");
  });
});
