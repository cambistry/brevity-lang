import { compileTree } from '../helpers.js';

describe('a published derived cell refuses', () => {
  it('a cell of Text', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @label *Text = "n={{ n }}"
    `)).toThrow(/'label' is declared '\*Text', and a string with a '\{\{ \}\}' hole is live text/);
  });

  it('a declared Text', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @label Text = "n={{ n }}"
    `)).toThrow();
  });

  it('&Text with no hole', () => {
    expect(() => compileTree(`
      @label &Text = "plain"
    `)).toThrow(/a published '&' cell is live text, a string with a '\{\{ \}\}' hole/);
  });
});
