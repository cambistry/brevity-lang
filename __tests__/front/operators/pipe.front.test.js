import { compileTree } from '../helpers.js';

describe('|> — compile errors', () => {
  it('a literal on the right', () => {
    expect(() => compileTree(`
      @g = (v Integer) -> v |> 3
    `)).toThrow("The right of '|>' is a call or a function: 'v |> f(a)' or 'v |> f'");
  });

  it('an unbound name on the right', () => {
    expect(() => compileTree(`
      @g = (v Integer) -> v |> nothing
    `)).toThrow("'nothing' is not defined");
  });
});
