import { compileTree } from '../helpers.js';

// A file-level function's param is written: its callers never type it
// (notes/every-name-is-typed-2026-12-08.md). One that takes any value is \`Anything\`.
describe('untyped param of a file-level function', () => {
  it('is refused', () => {
    expect(() => compileTree(`
      double = (n) -> { n * 2 }
      @test = {
        result Integer = double(21)
        return :result
      }
    `)).toThrow("Param 'n' of 'double' needs a type: a function's params are written. Write it: 'n T', or 'n Anything'");
  });
});
