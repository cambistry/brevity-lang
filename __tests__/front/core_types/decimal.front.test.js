import { compileTree } from '../helpers.js';

describe('Decimal non-terminating division (compile-time)', () => {
  it('literal 1.0 / 3.0 → compile error', () => {
    expect(() => compileTree(`
      @test = () -> result: 1.0 / 3.0
    `)).toThrow();
  });

  it('literal 1.0 / 7.0 → compile error', () => {
    expect(() => compileTree(`
      @test = () -> result: 1.0 / 7.0
    `)).toThrow();
  });

  it('literal 1.0 / 0.3 → compile error (0.3 = 3/10 → after cancel, 3)', () => {
    expect(() => compileTree(`
      @test = () -> result: 1.0 / 0.3
    `)).toThrow();
  });
});
