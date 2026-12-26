import { compileTree } from '../helpers.js';

describe('silent name — definition', () => {
  it('`return value` in a silent function is an error', () => {
    expect(() => compileTree('@go. = (n Integer) -> { return n }\n'))
      .toThrow(/'@go\.' is silent — 'return' takes no value/);
  });
});

describe('silent name — invocation', () => {
  it('a silent call without `...` is an error', () => {
    expect(() => compileTree('fire. = { x Integer = 1 }\n@go = { fire.(); return 1 }\n'))
      .toThrow(/'fire\.' is silent — call it 'fire\(…\)\.\.\.'/);
  });

  it('calling `fire()` when only the silent `fire.` exists names the silent call', () => {
    expect(() => compileTree('fire. = { x Integer = 1 }\n@go = { fire(); return 1 }\n'))
      .toThrow(/'fire' is not defined — the silent 'fire\.' is called 'fire\(…\)\.\.\.'/);
  });

  it('`...` on a value-returning function is an error', () => {
    expect(() => compileTree('get = { return 10 }\n@go = { get...; return 1 }\n'))
      .toThrow(/'get' returns a value; '\.\.\.' needs a silent 'get\.'/);
  });

  it('a `...` call has no value', () => {
    expect(() => compileTree('fire. = { x Integer = 1 }\n@go = { n Integer = fire...; return 1 }\n'))
      .toThrow(/fire-and-forget call \('\.\.\.'\) has no value/);
  });

  it('a call never writes the silent dot: `bump.(7)...` names `bump(7)...`', () => {
    expect(() => compileTree('bump. = (n Integer) -> { x Integer = n }\n@go = { bump.(7)...; return 1 }\n'))
      .toThrow(/never writes the silent dot — write 'bump\(…\)\.\.\.'/);
  });

  it('`fire.()...` names `fire...`', () => {
    expect(() => compileTree('fire. = { x Integer = 1 }\n@go = { fire.()...; return 1 }\n'))
      .toThrow(/never writes the silent dot — write 'fire\.\.\.'/);
  });
});
