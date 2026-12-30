import { compileTree } from '../helpers.js';

// A lambda writing its body's cell writes, and a class calling a writer while constructing is a
// writer (notes/a-lambda-writing-its-body-s-cell-writes-2026-12-29.md).
describe("a lambda writing its body's cell, in a read-only slot — compile errors", () => {
  it('a param, a typed bind', () => {
    expect(() => compileTree(`
      look = (f () -> (Integer)) : Integer -> { return f() }
      @w = {
        m *Integer = 0
        k = look(() -> {
          m <- 1
          return 1
        })
        return m + k
      }
    `)).toThrow("'look' takes a read-only function here, but this one writes (m <- …). Its param type would need '=>'");
    expect(() => compileTree(`
      @w = {
        m *Integer = 0
        f () -> (Integer) = () -> {
          m <- 1
          return 1
        }
        return f() + m
      }
    `)).toThrow("'f' takes a read-only function here, but this one writes (m <- …). Its type would need '=>'");
  });
});

describe("a lambda's own cell, or a read of its body's", () => {
  it('stands in a read-only slot', () => {
    expect(() => compileTree(`
      look = (f () -> (Integer)) : Integer -> { return f() }
      @own = {
        k = look(() -> {
          m *Integer = 0
          m <- 1
          return m
        })
        return k
      }
      @read = {
        m *Integer = 3
        k = look(() -> m)
        return k
      }
    `)).not.toThrow();
  });
});

describe('a class calling a writer while constructing — compile errors', () => {
  it('named for it, before a function constructing it; through an if too', () => {
    for (const bind of ['p, q = step!()', 'p, q = if (c) step!() else step!()']) {
      expect(() => compileTree(`
        k *Integer = 0
        step! = () -> {
          k <- k + 1
          return 1, 2
        }
        Box = (c Boolean) -> *{
          ${bind}
          @sum = { p + q }
        }
        @go! = { box = Box(true); return box.sum() }
      `)).toThrow("Class 'Box' writes (step!(…)) while constructing, so it must be named 'Box!'");
    }
  });
});
