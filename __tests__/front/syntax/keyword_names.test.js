import { compileTree } from '../helpers.js';
import { KEYWORDS } from '../../../src/lexer.js';
import { KEYWORD_ENTRIES } from '../../../src/parser.js';

const keywords = [...KEYWORDS];

describe('a keyword as a bare name', () => {
  it.each(keywords.filter(k => !KEYWORD_ENTRIES.has(k)))("'%s' can't name a function", (k) => {
    expect(() => compileTree(`${k} = (n Integer) -> { return n }\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a function; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a cell", (k) => {
    expect(() => compileTree(`${k} = 1\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a cell; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a cell declared with its type", (k) => {
    expect(() => compileTree(`${k} *Integer = 0\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a cell; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a local", (k) => {
    expect(() => compileTree(`@f = {\n  ${k} = 1\n  return 1\n}\n`))
      .toThrow(`'${k}' is a keyword and can't name a local; use '@${k}' or '#${k}' (line 2)`);
  });

  it.each(keywords)("'%s' can't name a param", (k) => {
    expect(() => compileTree(`@f = (${k} Integer) -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a param; take it under another name, '${k}: other' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a type", (k) => {
    expect(() => compileTree(`@f = () -> 1\n::${k} = (a: Integer)\n`))
      .toThrow(`'${k}' is a keyword and can't name a type (line 2)`);
  });

  it.each(keywords)("'%s' can't be bound by a destructure's :name", (k) => {
    expect(() => compileTree(`g = () -> (${k}: 1)\n@f = {\n  :${k} = g()\n  return 1\n}\n`))
      .toThrow(`'${k}' is a keyword and can't name a local; take it under another name, '${k}: other' (line 3)`);
  });
});
