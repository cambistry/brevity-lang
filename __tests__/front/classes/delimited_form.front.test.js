import { compileTree } from '../helpers.js';

describe('constructor delimited form — invalid forms', () => {
  it('Cls = * with no body opener (no params, no body) is a parse error', () => {
    expect(() => compileTree(`
      T = *
      @test = () -> 1
    `)).toThrow();
  });
});
