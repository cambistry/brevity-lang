import { compileTree } from '../helpers.js';

describe('a core type\'s functions — compile errors', () => {
  it('a name taken from two types', () => {
    expect(() => compileTree(`
      :size = Text
      :size = List
    `)).toThrow("'size' is declared twice (Text's and List's): rename one, 'size: other = List'");
  });

  it('a name the type has no function for', () => {
    expect(() => compileTree(`
      :nope = Text
    `)).toThrow("Text has no function 'nope'");
  });

  it('a keyword', () => {
    expect(() => compileTree(`
      :repeat = Text
    `)).toThrow("'repeat' is a keyword: bind Text's 'repeat' under another name, 'repeat: other = Text'");
  });

  it('not destructured, a core function is called by its type', () => {
    expect(() => compileTree(`
      @g = (t Text) -> {
        v Text = upper(t)
        return v
      }
    `)).toThrow("'upper' is not defined");
  });
});
