import { compileTree, functionIn, printContract } from '../helpers.js';

// A body ending on an `if` with an `else`, a branch of which returns: each other branch is given
// its `return` in the front end, so no target decides what a path falling out of it replies. A
// branch's value is returned (a bind's, its bound value: notes/what-a-bind-evaluates-to-2026-12-06.md);
// one ending on a lone `if` returns `()` past it (notes/a-silent-tail-2026-12-28.md, 8).
describe('an if with an else a branch of which returns', () => {
  const tree = compileTree(`
    @falls = (c Boolean) -> { if (c) { return 1 } else { x = 2 } }
    @chain = (k Integer) -> { if (k == 1) { return 1 } else if (k == 2) { x = 5 } else { if (k > 5) { return 6 } } }
  `);

  it("returns each branch's value, a bind's its bound value", () => {
    const tail = functionIn(tree, '@falls').body.at(-1);
    expect(tail.expr.else.body).toEqual([expect.objectContaining({ type: 'Return', fields: [expect.objectContaining({ expr: expect.objectContaining({ type: 'IntLiteral', value: '2' }) })] })]);
    expect(printContract(functionIn(tree, '@falls'))).toBe('@falls replies ["Integer"], (Boolean) -> (Integer), as a value (Boolean) -> (Integer)');
  });

  it("returns '()' past a lone if ending a branch, and is typed so", () => {
    const last = functionIn(tree, '@chain').body.at(-1).expr.else.else.body.at(-1);
    expect(last).toEqual(expect.objectContaining({ type: 'Return', fields: [] }));
    expect(printContract(functionIn(tree, '@chain'))).toBe('@chain replies null, (Integer) -> (Integer) | (), as a value (Integer) -> (Integer) | ()');
  });

  it("a declared reply '()' isn't one of is refused", () => {
    expect(() => compileTree(`
      @go = (k Integer) : Integer -> { if (k == 1) { return 1 } else { if (k > 5) { return 6 } } }
    `)).toThrow("'@go' declares its reply, and ends on an 'if' a branch of which gives no value: falling out of it, it replies '()'. Give that branch a value, or a 'return'");
  });
});

// A silent function's bare `return` ends the call (src/branch_order.js): lowered as a replying
// function's guard is, what follows it the `else` of the branch it falls out of, and the `return`
// itself, ending its path, nothing. No `return` is left for a target to read.
describe("a silent function's bare return", () => {
  const tree = compileTree(`
    n *Integer = 0
    @early. = (c Boolean) -> {
      if (c) { return }
      n <- n + 1
    }
    @lone. = (c Boolean) -> { if (c) { return } }
    @chain. = (k Integer) -> {
      if (k == 1) { return } else if (k == 2) { n <- 20; return }
      n <- 30
    }
  `);
  const holdsReturn = (n) => !!n && typeof n === 'object' && (n.type === 'Return' || Object.values(n).some(holdsReturn));

  it('a guard: what follows is its else, the if a statement', () => {
    const [, guard, end] = functionIn(tree, '@early.').body;
    expect(guard.type).toBe('ExprStatement');
    expect(guard.expr.then.body).toEqual([]);
    expect(guard.expr.else.body[0]).toEqual(expect.objectContaining({ type: 'SetStatement', name: 'n' }));
    expect(end.type).toBe('SilentTerminator');
  });

  it('a lone if holding one, and an else if chain: no return left', () => {
    for (const name of ['@early.', '@lone.', '@chain.']) expect(holdsReturn(functionIn(tree, name).body)).toBe(false);
    const chain = functionIn(tree, '@chain.').body[1].expr;
    expect(chain.else.then.body.map(s => s.type)).toEqual(['SetStatement', 'ExprStatement']);
    expect(chain.else.else.body[0]).toEqual(expect.objectContaining({ type: 'SetStatement', name: 'n' }));
  });
});

// A bare `return` the guard's lowering leaves (more than one path falls past it, or it's in a
// loop's body) exits a `catch` that is the function's body, past its params' checks.
describe("a silent function's return that isn't a guard", () => {
  const tree = compileTree(`
    n *Integer = 0
    @twoFall. = (k Integer) -> {
      if (k == 1) { return } else if (k == 2) { n <- 5 } else { n <- 7 }
      n <- n + 1
    }
    @inLoop. = (k Integer) -> {
      repeat while (n < k) {
        if (n == 2) { return }
        n <- n + 1
      }
    }
    @ownLabel. = (c Boolean) -> {
      if (c) { n <- 1 } else { return }
      catch #return {
        if (c) #return
        n <- 9
      }
    }
    @local. = (c Boolean) -> {
      f. = (b Boolean) -> {
        if (b) { n <- 2 } else { return }
        n <- n + 20
      }
      f.(c)
    }
  `);
  const holdsReturn = (n) => !!n && typeof n === 'object' && (n.type === 'Return' || Object.values(n).some(holdsReturn));
  const catchOf = (body) => body.find(s => s.expr?.type === 'CatchExpr')?.expr;
  const exits = (n, label) => !!n && typeof n === 'object' && ((n.type === 'LabelInvoke' && n.label === label) || Object.values(n).some(m => exits(m, label)));

  it('its body past the checks is a void catch #return, each return an exit of it', () => {
    for (const name of ['@twoFall.', '@inLoop.']) {
      const body = functionIn(tree, name).body;
      expect(body.map(s => s.type)).toEqual(['Assign', 'ExprStatement', 'SilentTerminator']);
      expect(catchOf(body)).toEqual(expect.objectContaining({ label: '#return', isVoid: true }));
      expect(exits(catchOf(body), '#return')).toBe(true);
      expect(holdsReturn(body)).toBe(false);
    }
  });

  it("is numbered where the function writes the label, and a lambda's is its bind's name's", () => {
    const own = catchOf(functionIn(tree, '@ownLabel.').body);
    expect(own.label).toBe('#return1');
    expect(exits(own, '#return1')).toBe(true);
    const f = functionIn(tree, '@local.').body.find(s => s.name === 'f.').value;
    expect(catchOf(f.body)).toEqual(expect.objectContaining({ label: '#return', isVoid: true }));
    expect(holdsReturn(f.body)).toBe(false);
  });
});
