import { compileTree } from '../helpers.js';

describe('lineal function — compile errors', () => {
  it('assigning result of silent function is a compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        result Integer = fire.()
        return result
      end @test
      fire. = () -->
      end fire
    `)).toThrow(/'fire\.' is silent/);
  });

  it("'=' at the end of a name's line owes a value: it doesn't open the lineal form", () => {
    expect(() => compileTree(`
      @go =
        return answer: "x"
    `)).toThrow(/'return' cannot be the right-hand side of '='/);
  });

  it('a name, then params on the next lines, then `=` alone, is no function', () => {
    expect(() => compileTree(`
      double
        n Integer
        =
        return result: (n * 2)
    `)).toThrow();
  });
});

describe('lineal function — edge cases', () => {
  it('plain assign from function returning 2 positionals is refused', () => {
    expect(() => compileTree(`
      @testTooMany = () -->
        a Integer = getTwo()
        return result: a
      end @testTooMany

      getTwo = () -->
        return (1, 2)
      end getTwo
    `)).toThrow("'getTwo()' replies 2 values, and this takes one value");
  });
});

// A lineal function (notes/lineal-bodies-2026-12-02.md): params in parens, on one line or one
// per line, `-->`, the body, and a closer naming the binding as written.
describe('lineal function — forms and closers', () => {
  it('the name written against end is no closer', () => {
    expect(() => compileTree(`
      @go = (k Integer) -->
        k
      end@go
    `)).toThrow();
  });

  it('a closer names the binding as it is bound', () => {
    expect(() => compileTree(`
      parse = (t Text) -->
        t
      end #parse
      @go = () -> parse("x")
    `)).toThrow("'end #parse' doesn't close 'parse': write 'end parse'");
  });

  it('a silent name\'s closer may leave its dot off', () => {
    expect(() => compileTree(`
      @tick. = () -->
        x Integer = 1
      end @tick
      @tock. = () -->
        x Integer = 2
      end @tock.
    `)).not.toThrow();
  });

  it('a closer with a dot closes only a silent name', () => {
    expect(() => compileTree(`
      @go = () -->
        x Integer = 1
      end @go.
    `)).toThrow("'end @go.' doesn't close '@go': write 'end @go'");
  });
});
