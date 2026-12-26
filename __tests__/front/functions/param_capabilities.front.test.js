import { compileTree } from '../helpers.js';

describe('param capabilities — compile errors', () => {
  it('passing *Integer ref without grant marker → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        n *Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(n)
        return result: n
      end @test
    `)).toThrow();
  });

  it('granting * on a non-ref local → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        n Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(*n)
        return result: n
      end @test
    `)).toThrow(/not a ref cell/);
  });

  it('granting * to a by-val parameter → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        n *Integer = 0
        reader = (x Integer) -> { x + 1 }
        reader(*n)
        return result: n
      end @test
    `)).toThrow();
  });

  it('legacy &n cell-handoff against *Type param → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        n *Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(&n)
        return result: n
      end @test
    `)).toThrow(/use '\*n'/);
  });
});
