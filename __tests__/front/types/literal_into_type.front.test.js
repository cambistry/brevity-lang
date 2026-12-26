import { compileTree } from '../helpers.js';

describe('a literal where a narrower type is declared', () => {
  it('is refused in a bind', () => {
    expect(() => compileTree(`
      @f = {
        x Integer = 1.5
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Decimal");
  });

  it('is refused in a default', () => {
    expect(() => compileTree(`
      @f = (x Integer = 1.5) -> { return x }
    `)).toThrow("Param 'x': its default is a Decimal, and it takes an Integer");
  });

  it('is refused in a return', () => {
    expect(() => compileTree(`
      @f = () : Integer -> { return 1.5 }
    `)).toThrow("'@f' declares 'Integer', and a path returns Decimal");
  });

  it('is refused in an arg', () => {
    expect(() => compileTree(`
      g = (x Integer) -> { return x }
      @f = { return g(1.5) }
    `)).toThrow("'g()' positional arg 1: 'Decimal' is not assignable to 'Integer'");
  });

  it('is refused in a term\'s field', () => {
    expect(() => compileTree(`
      term T(x: Integer)
      @f = { return T(x: 1.5) }
    `)).toThrow("Type construction 'T(...)' named arg 'x': 'Decimal' is not assignable to 'Integer'");
  });

  it('a Float literal goes into no other type', () => {
    expect(() => compileTree(`
      @f = {
        x Decimal = 1.5e0
        return x
      }
    `)).toThrow("Cannot bind 'x Decimal' to a value that is Float");
  });

  it('is refused in an if of literals, as each branch\'s literal would be', () => {
    expect(() => compileTree(`
      @f = (c Boolean) -> {
        x Integer = if (c) 1 else 2.5
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that can be Integer | Decimal");
  });

  it('is refused in an arg of an if of literals', () => {
    expect(() => compileTree(`
      g = (x Integer) -> { return x }
      @f = (c Boolean) -> g(if (c) 1 else 2.5)
    `)).toThrow("'g()' positional arg 1: 'Integer | Decimal' is not assignable to 'Integer'");
  });

  it('is refused in a return of an if of literals', () => {
    expect(() => compileTree(`
      @f = (c Boolean) : Decimal -> if (c) 1 else 2.5e0
    `)).toThrow("'@f' declares 'Decimal', and a path returns Integer | Float");
  });

  it('is refused in a cell write of an if of literals', () => {
    expect(() => compileTree(`
      x *Integer = 0
      @f. = (c Boolean) -> { x <- if (c) 1 else 2.5 }
    `)).toThrow("Cannot set 'x *Integer' to a value that is Integer | Decimal");
  });

  it('is refused in a default of an expression of literals', () => {
    expect(() => compileTree(`
      @f = (x Integer = 1 + 0.5) -> { return x }
    `)).toThrow("Param 'x': its default is a Decimal, and it takes an Integer");
  });
});
