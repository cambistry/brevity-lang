import { compileTree } from '../helpers.js';

describe('public constants — compile errors', () => {
  it('attempting to `set` a public binding → compile error', () => {
    expect(() => compileTree(`
      @magic = "x"
      @magic <- "new"
    `)).toThrow();
  });

  it('duplicate public constant → compile error', () => {
    expect(() => compileTree(`
      @magic = "x"
      @magic = "y"
    `)).toThrow();
  });

  it('duplicate public binding (constant + handler) → compile error', () => {
    expect(() => compileTree(`
      @magic = "x"
      @magic = { return 1 as Integer }
    `)).toThrow();
  });
});
