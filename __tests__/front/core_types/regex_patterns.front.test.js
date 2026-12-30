import { compileTree, functionIn, printContract } from '../helpers.js';

// A regex is written where it's used, a built-in pattern method's pattern
// (notes/regex-is-a-value-2026-12-30.md): a pattern chosen by an `if` is an `if` of calls, each
// call's pattern one form; a regex anywhere else is refused.
describe('a regex pattern', () => {
  it('chosen by an if, is an if of calls, each of one form', () => {
    const tree = compileTree(`
      @pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else if (t == "") "" else /b+/)
    `);
    const choice = functionIn(tree, '@pattern').body.find(s => s.type === 'Reply').fields[0].expr;
    const calls = [];
    for (let at = choice; at?.type === 'IfExpr'; at = at.else.type === 'IfExpr' ? at.else : at.else.expr) {
      calls.push(at.then.expr);
      if (at.else.type === 'IfBranch' && at.else.expr.type !== 'IfExpr') calls.push(at.else.expr);
    }
    expect(printContract(choice)).toBe('if Boolean');
    expect(calls.map(c => `${c.type} ${c.method}, its pattern ${c.args[1].type}`)).toEqual([
      'TextMethodExpr contains, its pattern StringLiteral',
      'TextMethodExpr contains, its pattern StringLiteral',
      'TextMethodExpr contains, its pattern RegexLiteral',
    ]);
    expect(calls[0].args[0]).not.toBe(calls[2].args[0]);
  });

  // Each arg written before the pattern runs once, ahead of the condition: one that may run
  // something bound to a name of its own, in order, a literal or a name as it is.
  it('chosen by an if, binds each arg before it that may run something, in order, ahead of the if', () => {
    const tree = compileTree(`
      f = () -> "xbbx"
      @order = (c Boolean) -> Text.contains(f(), if (c) "a" else /b+/)
      @named = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
    `);
    // A block that is the whole reply is the function's own statements: the bind, then the reply.
    const body = functionIn(tree, '@order').body;
    const at = body.findIndex(s => s.type === 'Reply');
    const choice = body[at].fields[0].expr;
    expect(printContract(choice)).toBe('if Boolean');
    const [one, other] = [choice.then.expr, choice.else.expr].map(c => c.args[0]);
    expect([one.type, other.type, one.name === other.name]).toEqual(['Identifier', 'Identifier', true]);
    const bound = body.findIndex(s => s.type === 'Assign' && s.name === one.name);
    const called = body.findIndex(s => s.type === 'Assign' && s.value.type === 'FunctionCallExpr' && s.value.callee.name === 'f');
    expect([called < bound, bound < at, called >= 0]).toEqual([true, true, true]);
    const named = functionIn(tree, '@named').body.find(s => s.type === 'Reply').fields[0].expr;
    expect(named.type).toBe('IfExpr');
  });

  it('is refused anywhere but a pattern', () => {
    expect(() => compileTree(`
      @named = {
        r = /b+/
        return Text.contains("x", r)
      }
    `)).toThrow("a regex (/b+/) is written where it's used");
    expect(() => compileTree(`
      @replied = { return /b+/ }
    `)).toThrow("a regex (/b+/) is written where it's used");
    expect(() => compileTree(`
      f = (x Text) -> x
      @passed = { return f(/b+/) }
    `)).toThrow("a regex (/b+/) is written where it's used");
    expect(() => compileTree(`
      @replacement = { return Text.replace("ab", "a", /b/) }
    `)).toThrow("a regex (/b/) is written where it's used");
  });

  it('chosen by an if, has a value each branch', () => {
    expect(() => compileTree(`
      @pattern = (c Boolean) -> Text.contains("x", if (c) {
        y = 1
        "a"
      } else /b+/)
    `)).toThrow("'contains': each branch of a pattern chosen by an 'if' is one value");
  });
});
