import { compileTree } from '../helpers.js';

describe('Function types — compile errors', () => {
  it('type mismatch error for incompatible function signatures', () => {
    const source = `
      @test = () -->
        f = (x Text) -> { 100 }
        f2 () -> (Integer) = &f
        return f2()
      end @test
    `;
    expect(() => compileTree(source)).toThrow("'f2' is declared () -> (Integer), and this function is (Text) -> (Integer)");
  });
});
