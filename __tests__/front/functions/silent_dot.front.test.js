import { compileTree, functionIn, printContract } from '../helpers.js';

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

// An op a dependency's use destructures, launched: as a dotted call of it is. Its silent dot,
// elided, is given back (`note.`), or dropped where its document makes the plain name silent
// (`log (Integer) => .`); one that replies is refused by the rule.
describe('silent name — a destructured op, launched', () => {
  const remotes = [{ path: './svc', service: { public: {
    fi: [{ args: ['Integer'], re: ['Integer'], writes: false }],
    log: [{ args: ['Integer'], writes: true, silent: true }],
    'note.': [{ args: ['Integer'], writes: true, noReply: true }],
  } } }];

  it('a silent one, by its dot or its document, is sent to it', () => {
    const tree = compileTree(`
      use :log, :note. = "./svc"
      @l! = (n Integer) -> {
        log(n)...
        note(n)...
        return 1
      }
    `, { remotes });
    expect(functionIn(tree, '@l!').body.slice(1, 3).map(s => printContract(s.expr))).toEqual([
      'log() to static ./svc op log, args tagged "Integer"',
      'note.() to static ./svc op note., args tagged "Integer"',
    ]);
  });

  it('one that replies is refused', () => {
    expect(() => compileTree(`
      use :fi = "./svc"
      @l! = (n Integer) -> {
        fi(n)...
        return 1
      }
    `, { remotes })).toThrow(/'fi' returns a value; '\.\.\.' needs a silent 'fi\.'/);
  });

  it('a silent one by its document, called without \`...\`, is refused', () => {
    expect(() => compileTree(`
      use :log = "./svc"
      @l! = (n Integer) -> {
        log(n)
        return 1
      }
    `, { remotes })).toThrow(/'log' is silent — call it 'log\(…\)\.\.\.'/);
  });

  it('a silent one by its dot, called without \`...\`, is refused', () => {
    expect(() => compileTree(`
      use :note. = "./svc"
      @l! = (n Integer) -> {
        note.(n)
        return 1
      }
    `, { remotes })).toThrow(/'note\.' is silent — call it 'note\(…\)\.\.\.'/);
  });
});
