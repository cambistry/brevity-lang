import { compileTree } from '../helpers.js';

describe('@params — compile errors', () => {
  it('same-line params without pipes → compile error', () => {
    expect(() => compileTree('@go :n Integer -> :n\n')).toThrow();
  });

  it('paren-style params → compile error', () => {
    expect(() => compileTree('@go(n: Integer) -> :n\n')).toThrow(/Unexpected token after '@go'/);
  });
});
