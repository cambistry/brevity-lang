import { compileTree } from '../helpers.js';

describe('file-class header — delimited, rejected forms', () => {
  it('( deps ) -> *{body} followed by extra content after `}` is a parse error', () => {
    expect(() => compileTree(`
      ( value: Integer ) -> *{
        @get = () -> value
      }
      @stray = () -> 1
    `)).toThrow();
  });
});

describe('file-class header — no-paren delimited forms', () => {
  it('* = body . (star not alone on its line) is a parse error', () => {
    expect(() => compileTree(`
      * =
        @hello = () -> greeting: "hi"
        .
    `)).toThrow();
  });

  it('* -> expr (no params, tail form on same line) is a parse error', () => {
    expect(() => compileTree(`
      * -> "hi"
    `)).toThrow();
  });
});

describe('file-class header — lineal', () => {
  it('dependency entries are refused: a factory takes no DI', () => {
    expect(() => compileTree(`
      *(
        "/services/counter": Counter {
          get () -> (count: Integer)
        }
        base: Integer
      ) -->

      @go = { :count Integer = Counter.get(); return :count }
    `)).toThrow(/A '\*' file header is a factory's params and takes no DI \('"\/services\/counter"'\)/);
  });
});

describe('file-class header — rejected forms', () => {
  it('a lone `*`, params, a lone `*` is no header', () => {
    expect(() => compileTree(`
      *
        value Integer
      *
      @get = () -> value
    `)).toThrow();
  });

  it('( params ) *{ body } takes an arrow', () => {
    expect(() => compileTree(`
      ( value Integer ) *{
        @get = () -> value
      }
    `)).toThrow("Expected '->' or '-->' after the params, got STAR '*'");
  });
});
