import { compileTree } from '../helpers.js';

describe('higher-order functions — & enforcement', () => {
  it('bare function name in typed function slot throws', () => {
    expect(() => compileTree(`
      @go = () -->
        apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
        double = (x Integer) ->  x * 2
        result Integer = apply(5, double)
        return :result
      end @go
    `)).toThrow(/use &double/);
  });

  it('bare function name in Function-typed slot throws', () => {
    expect(() => compileTree(`
      transform = (
        n Integer
        f Function
      ) -->
        return f(n) as Integer
      end transform

      @go = () -->
        double = (x Integer) ->  x * 2
        result Integer = transform(5, double)
        return :result
      end @go
    `)).toThrow(/use &double/);
  });

  // Parens are optional on a zero-arity call, so a bare name is a call and the
  // function itself is always `&f` (notes/zero-arity-calls-2026-11-06.md).
  it('`f as Function` is an error naming `&f`', () => {
    expect(() => compileTree(`
      @go = {
        f = (x Integer) -> x + 1
        g = f as Function
        return r: g(1)
      }
    `)).toThrow(/'f as Function' — the function itself is '&f'/);
  });

  it("the file's function `as Function` is an error naming `&top`", () => {
    expect(() => compileTree(`
      top = (x Integer) -> x + 1
      @go = {
        g = top as Function
        return r: g(1)
      }
    `)).toThrow(/'top as Function' — the function itself is '&top'/);
  });

  it('a bare name of a function with params is an error, not an alias', () => {
    expect(() => compileTree(`
      @go = {
        f = (x Integer) -> x + 1
        g = f
        return r: g(1)
      }
    `)).toThrow(/'f' takes arguments — call it 'f\(…\)', or use &f/);
  });
});

describe('calling a function value — one slot, one value', () => {
  it('a function replying two values, called for one, is refused', () => {
    expect(() => compileTree(`
      @twoValues = {
        f = (x Integer) -> { return x, x }
        g = &f
        return r: g(1)
      }
    `)).toThrow("'g()' replies 2 values, and this takes one value");
  });

  it('a function replying a name, called for one value, is refused', () => {
    expect(() => compileTree(`
      @namedValue = {
        f = (x Integer) -> { return v: x }
        g = &f
        return r: g(1)
      }
    `)).toThrow("'g()' replies v: Integer, and this takes one value");
  });
});
