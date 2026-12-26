import { compileTree } from '../helpers.js';

describe('f, @f and #f are different functions', () => {
  it('a bare name doesn\'t reach @f', () => {
    expect(() => compileTree('@f = { return 1 }\n@g = { return f() }\n')).toThrow(/'f' isn't in scope — the public function is '@f'/);
    expect(() => compileTree('@f! = { return 1 }\n@g! = { return f!() }\n')).toThrow(/'f!' isn't in scope — the public function is '@f!'/);
  });

  it('a bare name doesn\'t reach #f', () => {
    expect(() => compileTree('#f = { return 1 }\n@g = { return f() }\n')).toThrow(/'f' isn't in scope — the function is '#f'/);
  });

  it('a chain from a bare name doesn\'t reach @f!', () => {
    expect(() => compileTree('@a *Integer = 0\n@f! = { @a <- 1 }\n@g! = {\n  f!().a\n}\n')).toThrow(/'f!' isn't in scope — the public function is '@f!'/);
  });
});
