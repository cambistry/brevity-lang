import { compileTree } from '../helpers.js';

describe('silent function — compile errors', () => {
  it('calling silent private function without `...` → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        fire.()
        return answer: "done"
      end @test

      fire. = () -> ...
    `)).toThrow(/'fire\.' is silent — call it 'fire\(…\)\.\.\.'/);
  });

  it('assigning result of silent private function → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        result Integer = fire.()
        return result
      end @test
      fire. = () -> ...
    `)).toThrow(/'fire\.' is silent/);
  });

  it('assigning result of silent lambda → compile error', () => {
    expect(() => compileTree(`
      x *Integer = 0

      @test = () -->
        apply! = (v Integer) ->  x <- v .
        result Integer = apply!(42)
        return x
      end @test
    `)).toThrow(/Cannot assign result of silent function/);
  });

  it('silent function used in expression → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = 1 + fire.()
        return :x
      end @test

      fire. = () -> ...
    `)).toThrow(/Silent function 'fire\.' cannot be used in an expression/);
  });

  it('silent function used as argument → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        double = (n Integer) ->  n * 2
        result Integer = double(fire.())
        return :result
      end @test

      fire. = () -> ...
    `)).toThrow(/Silent function 'fire\.' cannot be used as an argument/);
  });

  it('silent function used as return value → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        return fire.()
      end @test

      fire. = () -> ...
    `)).toThrow(/Silent function 'fire\.' cannot be used as a return value/);
  });
});
