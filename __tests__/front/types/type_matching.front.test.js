import { compileTree } from '../helpers.js';

describe('type matching — compile errors', () => {
  it('named param without type annotation throws', () => {
    expect(() => compileTree('@add = (a:, b: Integer) -> sum: a + b\n')).toThrow(
      /requires a type annotation/,
    );
  });
});
