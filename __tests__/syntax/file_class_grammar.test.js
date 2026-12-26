import { compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// File-class grammar — header forms
//
// A file-class header is the same as any class header without the `Name =`
// prefix:
//   ( deps ) -> *{ body }                              — braced body
//   *( deps ) -->                                      — lineal: the body is the rest of the file
//   *{ body }                                          — no params
// Entries may be one per line, inside the parens.
//
// The headerless file-class has no header, so it has no opener token; the
// body begins directly. A leading `=`, `{`, or `->` at file start is a parse
// error (those are openers for a header that doesn't exist).
// ═══════════════════════════════════════════════════════════════════════════════

describe('file-class header — delimited', () => {
  it("( deps ) -> *{ body } (delimited body)", () => {
    expect(() => compileSource(`
      ( value: Integer ) -> *{
        @get = () -> value
      }
    `)).not.toThrow();
  });

  it("( deps ) -> *{ body } (optional arrow)", () => {
    expect(() => compileSource(`
      ( value: Integer ) -> *{
        @get = () -> value
      }
    `)).not.toThrow();
  });

  it("( deps ) -> *{ body }", () => {
    expect(() => compileSource(`
      ( value: Integer ) -> *{ @get = () -> value }
    `)).not.toThrow();
  });

  it('multi-line entries', () => {
    expect(() => compileSource(`
      (
        name: Text
        count: Integer
      ) -> *{
        @get = () -> name
      }
    `)).not.toThrow();
  });
});

describe('headerless file-class — accepted forms', () => {
  it('headerless file with handlers compiles', () => {
    expect(() => compileSource(`
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('file-class header — no-paren delimited forms', () => {
  it('* { body } (no params, delimited body)', () => {
    expect(() => compileSource(`
      () -> *{
        @hello = () -> greeting: "hi"
      }
    `)).not.toThrow();
  });

  it('* {} (no params, empty body)', () => {
    expect(() => compileSource(`
      () -> *{}
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Lineal file-class headers: `-->`, the rest of the file the body
// ═══════════════════════════════════════════════════════════════════════════════

describe('file-class header — lineal', () => {
  it('*( params ) --> runs to the end of the file', () => {
    expect(() => compileSource(`
      *( value Integer ) -->
      @get = () -> value

      @twice = () -> value * 2
    `)).not.toThrow();
  });

  it('params one per line', () => {
    expect(() => compileSource(`
      *(
        name: Text
        count: Integer
      ) -->
        @label = () -> line: name
    `)).not.toThrow();
  });

  it('*() --> (no params)', () => {
    expect(() => compileSource(`
      *() -->
      @hello = () -> greeting: "hi"
    `)).not.toThrow();
  });

  it('*() --> with nothing after it', () => {
    expect(() => compileSource(`
      *() -->
    `)).not.toThrow();
  });
});

