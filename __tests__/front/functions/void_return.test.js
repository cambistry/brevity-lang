import { compileTree } from '../helpers.js';

describe('void return — compile errors', () => {
  it('cannot bind result of empty-body lambda to a typed name', () => {
    expect(() => compileTree(`
      @test = () -->
        fn = () -> { }
        x Integer = fn()
        return :x
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });

  it('cannot bind result of -> () lambda', () => {
    expect(() => compileTree(`
      @test = () -->
        fn = () -> ()
        x = fn()
        return :x
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });

  it('cannot use () as an argument to another function', () => {
    expect(() => compileTree(`
      @test = () -->
        fn = () -> ()
        double = (n Integer) -> n * 2
        result Integer = double(fn())
        return :result
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });

  it('cannot use () in an arithmetic expression', () => {
    expect(() => compileTree(`
      @test = () -->
        fn = () -> ()
        x Integer = 1 + fn()
        return :x
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });

  it('cannot use () as a reply field value', () => {
    expect(() => compileTree(`
      @test = () -->
        fn = () -> ()
        return result: fn()
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });
});

describe('the `()` literal is the empty tuple — compile errors', () => {
  it('a bind of another type', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = ()
        return :x
      end @test
    `)).toThrow("Cannot bind 'x Integer' to a value that is ()");
  });

  it('alone in a call\'s parens: no args', () => {
    expect(() => compileTree(`
      noop = (a Integer) -> a
      @test = () -->
        result = noop(())
        return :result
      end @test
    `)).toThrow("'noop()' call doesn't match any function signature");
  });

  it('in an arithmetic expression', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = 1 + ()
        return :x
      end @test
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got an Integer and a ()");
  });
});
