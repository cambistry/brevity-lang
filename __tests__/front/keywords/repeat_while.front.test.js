import { compileTree } from '../helpers.js';

describe('repeat while — compile errors (repeat is non-assignable)', () => {
  it('plain assignment to outer-scope variable in block body → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = 0
        repeat while true {
          x = 1
        }
        return :x
      end @test
    `)).toThrow(/re-bind.*'x'|'x'.*re-bind|cannot re-bind/i);
  });

  it('plain assignment to outer-scope variable in single-line body → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = 0
        repeat while true x = 1
        return :x
      end @test
    `)).toThrow(/re-bind.*'x'|'x'.*re-bind|cannot re-bind/i);
  });

  it('cannot bind a `repeat` to a name (RHS of `=`)', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        y = repeat while x > 0 { x <- x - 1 }
        return :y
      end @test
    `)).toThrow(/repeat|unexpected.*expression/i);
  });

  it('cannot wrap a `repeat` in parens as an expression value', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        return result: (repeat while x > 0 { x <- x - 1 })
      end @test
    `)).toThrow(/repeat|unexpected.*expression/i);
  });

  it('cannot use a `repeat` as a function argument', () => {
    expect(() => compileTree(`
      noop = (a) -> a
      @test = () -->
        x *Integer = 5
        result = noop(repeat while x > 0 { x <- x - 1 })
        return :result
      end @test
    `)).toThrow(/repeat|unexpected.*expression/i);
  });

  it('cannot bind the result of a tail-repeat lambda (void)', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        fn! = {
          repeat while x > 0 {
            x <- x - 1
          }
        }
        result = fn!()
        return :result
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });
});

// A loop's body is checked as a function body is, with the names around it.
describe('repeat while — the body is checked', () => {
  it('a bind in the body', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        k *Integer = 0
        repeat while (k < 3) {
          t Text = n
          k <- k + 1
        }
        return k
      }
    `)).toThrow("Cannot bind 't Text' to 'n', which is Integer");
  });
});
