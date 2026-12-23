import { compileTree } from '../helpers.js';

describe("function — compile errors", () => {
  it("plain assignment to outer-scope variable inside function → compile error", () => {
    expect(() =>
      compileTree(`
      @go = () -->
        x Integer = 0
        fn = {
          x = 1
        }
        return :x
      end @go
    `),
    ).toThrow(/re-bind.*'x'|'x'.*re-bind|cannot re-bind/i);
  });

  // A function's params are written: its callers never type them.
  it("a local function's param with no type → compile error", () => {
    expect(() =>
      compileTree(`
      @go = () -->
        fn = (a) -> a + 1
        r Integer = fn(1)
        return :r
      end @go
    `),
    ).toThrow("Param 'a' of 'fn' needs a type: a function's params are written. Write it: 'a T', or 'a Anything'");
  });

  it("a named function's bare param → compile error", () => {
    expect(() =>
      compileTree(`
      double = a -> a * 2
      @go = { r Integer = double(1); return :r }
    `),
    ).toThrow("Param 'a' of 'double' needs a type");
  });

  it("a class's constructor param with no type → compile error", () => {
    expect(() =>
      compileTree(`
      C = (n) -> *{ @get = () -> 1 }
      @go = { c = C(1); return 1 }
    `),
    ).toThrow("Param 'n' of 'C' needs a type");
  });
});
