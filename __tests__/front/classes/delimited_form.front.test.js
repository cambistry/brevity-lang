import { compileTree } from '../helpers.js';

describe('constructor delimited form — invalid forms', () => {
  it('defaults that name each other are an error', () => {
    expect(() => compileTree('C = (a Integer = b, b Integer = a) -> *{}\n@go = () -> 1')).toThrow('Param defaults form a cycle: a → b → a');
  });

  it('Cls = * with no body opener (no params, no body) is a parse error', () => {
    expect(() => compileTree(`
      T = *
      @test = () -> 1
    `)).toThrow();
  });
});
