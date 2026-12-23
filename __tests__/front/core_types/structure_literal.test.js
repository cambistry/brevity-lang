import { compileTree } from '../helpers.js';

describe('a tuple — compile-time checks', () => {
  it('(x) = 1, 2 — one name takes one positional value: an arity mismatch', () => {
    expect(() => compileTree(`
      @go = {
        (x) = 1, 2
        return x
      }
    `)).toThrow("Arity mismatch: '(x) = (1, 2)' takes 1 positional value, and the tuple holds 2");
  });

  it('x, y = 1, 2, 3 — every positional value is accounted for', () => {
    expect(() => compileTree(`
      @go = {
        x, y = 1, 2, 3
        return x
      }
    `)).toThrow("Arity mismatch: 'x, y = (1, 2, 3)' takes 2 positional values, and the tuple holds 3");
  });

  // \`Tuple\` names nothing: a tuple is described by its slots' types.
  it('Tuple is no type: a bind written with it is refused', () => {
    expect(() => compileTree(`
      @test = {
        a Tuple = (1, 2)
        return ...a
      }
    `)).toThrow();
  });

  it('Tuple(…) is not defined: parens build a tuple', () => {
    expect(() => compileTree(`
      @test = {
        a = Tuple(1, 2)
        return ...a
      }
    `)).toThrow("'Tuple' is not defined");
  });

  it(':a, :b = (a: 1) — missing field b throws', () => {
    expect(() => compileTree(`
      @test = () -->
        :a, :b = (a: 1)
        return result: a
      end @test
    `)).toThrow(/Field 'b' not found/);
  });
});
