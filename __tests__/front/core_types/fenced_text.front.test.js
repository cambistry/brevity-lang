import { compileTree } from '../helpers.js';

describe('fenced text — compile errors', () => {
  it('a blank line between a name and `=` alone on its line', () => {
    expect(() => compileTree(`
      @go = {
        x

        =
        5
        return x
      }
    `)).toThrow();
  });

  it('an unclosed #{ in = fenced text', () => {
    expect(() => compileTree(`
      @go = {
        t Text =
          =====
          a #{ unclosed
          =====
        return t
      }
    `)).toThrow('Unterminated interpolation #{…} in string literal');
  });

  it('text on the opening fence\'s line', () => {
    expect(() => compileTree(`
      @f = {
        t Text = --- one
          ---
        return :t
      }
    `)).toThrow(/Text on a fence's own line/);
  });

  it('a line indented less than the closing fence', () => {
    expect(() => compileTree(`
      @f = {
        t Text = ---
          one
         two
          ---
        return :t
      }
    `)).toThrow(/indented less than its closing fence \(line 5\)/);
  });

  it('the end of the file inside fenced text', () => {
    expect(() => compileTree(`
      @f = {
        t Text = ===
          one
          ---
        return :t
      }
    `)).toThrow(/Unclosed fenced text: the '===' fence on line 3/);
  });

  it('=== is a fence, never an operator', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        b Boolean = a === 1
        return :b
      }
    `)).toThrow(/Text on a fence's own line/);
  });
});
