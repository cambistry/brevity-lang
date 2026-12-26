import { compileTree } from '../helpers.js';

describe('live text refuses', () => {
  it('a declared Text', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @f = {
        t Text = "n={{ n }}"
        return t
      }
    `)).toThrow(/'t' is declared 'Text', and a string with a '\{\{ \}\}' hole is live text/);
  });

  it('a declared cell of Text', () => {
    expect(() => compileTree(`
      n *Integer = 0
      label *Text = "n={{ n }}"
    `)).toThrow(/'label' is declared '\*Text'/);
  });

  it('a function\'s param that takes a value', () => {
    expect(() => compileTree(`
      n *Integer = 0
      show = (t Text) -> { t }
      @go = { return show("n={{ n }}") }
    `)).toThrow(/is live text \('&Text'\): write it in an element's content or attribute, pass it to a '&Text' param/);
  });

  it('a function\'s & param of another type', () => {
    expect(() => compileTree(`
      n *Integer = 0
      show = (t &Integer) -> {
        r Integer = t
        return r
      }
      @go = { return show("n={{ n }}") }
    `)).toThrow(/is live text \('&Text'\), and 'show''s 't' is '&Integer'/);
  });

  it('a hole that reads a local', () => {
    expect(() => compileTree(`
      @f = (who Text) -> {
        s = "hi {{ who }}"
        t Text = s
        return t
      }
    `)).toThrow(/reads 'who', a name local to where it's written/);
  });

  it('an unclosed hole', () => {
    expect(() => compileTree(`
      label = "a {{ b"
    `)).toThrow(/Unterminated '\{\{' in a string literal/);
  });
});
