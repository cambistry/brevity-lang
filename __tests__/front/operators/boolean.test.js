import { compileTree } from '../helpers.js';

describe('and, or, not — compile errors', () => {
  it('an operand that isn\'t a Boolean', () => {
    expect(() => compileTree(`
      @f = (k Integer) -> { return k and true }
    `)).toThrow("'and' takes Booleans: this operand is 'Integer'");
  });

  it('not on a Text', () => {
    expect(() => compileTree(`
      @f = (t Text) -> { return not t }
    `)).toThrow("'not' takes Booleans: this operand is 'Text'");
  });

  it('a keyword is not a name', () => {
    expect(() => compileTree(`
      @f = () -> {
        or Integer = 1
        return or
      }
    `)).toThrow();
  });
});
