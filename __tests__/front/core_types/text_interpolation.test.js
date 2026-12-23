import { compileTree } from '../helpers.js';

describe('Text — double-quoted string compile errors', () => {
  it('\\# not followed by { is a compile error', () => {
    expect(() => compileTree(`@bad = { return result: "a\\#b" }\n`))
      .toThrow();
  });

  it('bare backslash followed by unrecognised char is a compile error', () => {
    expect(() => compileTree(`@bad = { return result: "a\\qb" }\n`))
      .toThrow();
  });

  it('a part is one value: anything after it is a compile error', () => {
    expect(() => compileTree(`@bad = (a Integer, b Integer) -> "#{a b}"\n`))
      .toThrow("Unexpected");
  });

  it('bare \\ with nothing useful following it is a compile error', () => {
    // "\ " — backslash then space — not a valid escape
    expect(() => compileTree(`@bad = { return result: "a\\ b" }\n`))
      .toThrow();
  });
});
