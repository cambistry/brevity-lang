import { compileTree } from '../helpers.js';

describe('line breaks in brackets — compile errors', () => {
  it('a next line starting with . is a new item, not a member call', () => {
    expect(() => compileTree(`
      @f = (t Text) -> [
        t
        .size()
      ]
    `)).toThrow();
  });
});
