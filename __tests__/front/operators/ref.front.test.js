import { compileTree } from '../helpers.js';

describe('ref — compile errors', () => {
  it('rebinding with = → compile error', () => {
    expect(() => compileTree(`
      @test! = () -->
        a *Integer = 0
        a = 1
        return result: a
      end @test!
    `)).toThrow();
  });

  it('typed reassignment of ref → compile error', () => {
    expect(() => compileTree(`
      @test! = () -->
        a *Integer = 0
        a Integer = 1
        return result: a
      end @test!
    `)).toThrow();
  });

  it('passing non-ref with * → compile error', () => {
    expect(() => compileTree(`
      @test! = () -->
        a Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(*a)
        return result: a
      end @test!
    `)).toThrow();
  });

  it('passing ref without * → compile error', () => {
    expect(() => compileTree(`
      @test! = () -->
        a *Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(a)
        return result: a
      end @test!
    `)).toThrow();
  });

  it('legacy &a for cell write-grant → compile error directs to *a', () => {
    expect(() => compileTree(`
      @test! = () -->
        a *Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(&a)
        return result: a
      end @test!
    `)).toThrow(/use '\*a'/);
  });

  it('literal-form name = *<literal> → parse error', () => {
    expect(() => compileTree('a = *5\n')).toThrow();
  });

  it('literal-form with as Type → parse error', () => {
    expect(() => compileTree('a = *5 as Integer\n')).toThrow();
  });
});

describe('ref — public refs compile errors', () => {
  it('duplicate public binding (@val ref + @val handler) → compile error', () => {
    expect(() => compileTree(`
      @val *Integer = 0
      @val = { return 1 }
    `)).toThrow();
  });

  it('two public refs with same name → compile error', () => {
    expect(() => compileTree(`
      @val *Integer = 0
      @val *Text = "x"
    `)).toThrow();
  });
});
