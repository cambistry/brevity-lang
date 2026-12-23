import { compileTree } from '../helpers.js';

describe('conflicting type declarations — compile errors', () => {
  it('bare decl then a conflicting typed bind → error', () => {
    expect(() => compileTree(`@go = { x Integer; x Text = "hello"; return result: x }\n`))
      .toThrow(/Conflicting type declarations for 'x'/);
  });

  it('a typed bind then a conflicting bare decl', () => {
    expect(() => compileTree(`@go = { x Text = "hello"; x Integer; return result: x }\n`))
      .toThrow(/Conflicting type declarations for 'x'/);
  });

  it('x Integer = "hello" as Text — same-line conflict', () => {
    expect(() => compileTree(`@go = { x Integer = "hello" as Text; return result: x }\n`))
      .toThrow(/Conflicting type declarations for 'x'/);
  });

  it('two conflicting bare decls', () => {
    expect(() => compileTree(`@go = { x Integer; x Text; return result: x }\n`))
      .toThrow(/Conflicting type declarations for 'x'/);
  });
});
