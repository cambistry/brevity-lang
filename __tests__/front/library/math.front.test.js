import { compileTree } from '../helpers.js';

describe('Math.ceil', () => {
  it('ceil(Integer) is a compile error', () => {
    expect(() => compileTree(`
      @test = () -> result: Math.ceil(5)
    `)).toThrow();
  });
});
