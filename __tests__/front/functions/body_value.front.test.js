import { compileTree, functionIn, printContract } from '../helpers.js';

// A body's last line as its value, decided once in the front end (src/type_infer.js
// lowerBodyValues): a call written last is the body's `ImplicitReturn`; a body ending on a write
// or a lone `if` keeps it a statement and replies `()`, and one ending on a silent call replies
// nothing. A function ending on a silent call is silent (notes/a-silent-tail-2026-12-28.md):
// typed with no reply, and named with a `.`.
describe("a body's last line as its value", () => {
  const tree = compileTree(`
    term Sink(push.: () => .)
    n *Integer = 0
    g. = { n <- n + 1 }
    one = () -> { 1 }
    @tail = {
      x Integer = 1
      one()
    }
    @quiet. = {
      x Integer = 1
      g...
    }
    @field. = (s: Sink) -> { s.push.() }
    @lambdas. = {
      h = () -> { one() }
      q. = () -> { g... }
      s = Sink(push.: () -> { g... })
      s.push...
      q...
    }
    Watcher = (c &Integer) -> *{
      sub c, (v Integer) -> { g... }
    }
  `);
  const last = (body) => body.at(-1)?.type;
  const local = (fn, name) => functionIn(tree, fn).body.find(s => s.type === 'Assign' && s.name === name).value;

  it("a call written last is the body's value", () => {
    expect(last(functionIn(tree, '@tail').body)).toBe('ImplicitReturn');
    expect(last(local('@lambdas.', 'h').body)).toBe('ImplicitReturn');
  });

  it('a silent call written last is a statement, never the value', () => {
    expect(functionIn(tree, '@quiet.').body.map(s => s.type)).not.toContain('ImplicitReturn');
    expect(functionIn(tree, '@field.').body.map(s => s.type)).not.toContain('ImplicitReturn');
    expect(local('@lambdas.', 'q.').body.map(s => s.type)).not.toContain('ImplicitReturn');
  });

  it("a subscription's callback ending on a silent call gives no value", () => {
    const subs = [];
    const walk = (x) => { if (!x || typeof x !== 'object') return; if (x.type === 'SubscribeCall') subs.push(x); Object.values(x).forEach(walk); };
    walk(tree.actors);
    expect(subs.length).toBeGreaterThan(0);
    for (const sub of subs) expect(sub.body.map(s => s.type)).not.toContain('ImplicitReturn');
  });

  it('a lambda ending on a silent call is typed silent: no reply, and it writes', () => {
    expect(local('@lambdas.', 'q.').ty).toEqual(['%f', { writes: true }]);
    const fns = [];
    const walk = (x) => { if (!x || typeof x !== 'object') return; if (x.type === 'Function') fns.push(x); Object.values(x).forEach(walk); };
    walk(local('@lambdas.', 's'));
    expect(fns.map(f => f.ty)).toEqual([['%f', { writes: true }]]);
  });

  it('a lambda ending on a value keeps its reply', () => {
    expect(local('@lambdas.', 'h').ty).toEqual(['%f', { re: ['Integer'], writes: false }]);
  });
});

// A function ending on a silent call replies nothing, so its name says so with a `.`: one named
// without it is refused, whatever the silent call is (its own function's, a field's, a param's).
// A writer (`!`) replies itself, after its last line, so it doesn't end on the call.
describe('a function ending on a silent call is named silent', () => {
  it("an actor's function", () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @f = {
        x Integer = 1
        g...
      }
    `)).toThrow("'@f' ends on a silent call, so it replies nothing: name it '@f.'");
  });

  it("a silent field's call", () => {
    expect(() => compileTree(`
      term Sink(push.: () => .)
      @one = (s: Sink) -> { s.push.() }
    `)).toThrow("'@one' ends on a silent call, so it replies nothing: name it '@one.'");
  });

  it('a call through a param of a silent signature', () => {
    expect(() => compileTree(`
      run = (k: () => .) -> { k() }
    `)).toThrow("'run' ends on a silent call, so it replies nothing: name it 'run.'");
  });

  it('a lambda bound to a name', () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @f = {
        h = () -> { g... }
        return 1
      }
    `)).toThrow("'h' ends on a silent call, so it replies nothing: name it 'h.'");
  });

  it('a launch written last', () => {
    expect(() => compileTree(`
      Box = () -> *{
        c *Integer = 0
        @b! = { c <- 1 }
      }
      @go = {
        b = Box()
        b.b!()...
      }
    `)).toThrow("'@go' ends on a silent call, so it replies nothing: name it '@go.'");
  });

  it("a lone if a branch of which ends on one: that path replies nothing, the other '()'", () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @go = (c Boolean) -> {
        if (c) { g... }
      }
    `)).toThrow("'@go' ends on a silent call, so it replies nothing: name it '@go.'");
  });

  it('a writer replies itself after it', () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @f! = { g... }
    `)).not.toThrow();
  });
});

// A body that replies on one path (a value, or a bare \`return\`'s \`()\`) and ends on a silent call
// on another fits neither name: \`@go\` replies, \`@go.\` never does.
describe('a reply on one path and a silent end on another — compile errors', () => {
  const mixed = (name) => `'${name}' replies on one path and ends on a silent call on another, so no name fits it: '${name}' replies, and '${name}.' never does. Reply on every path, or on none`;

  it('a guard returning a value', () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @go = (c Boolean) -> {
        if (c) { return 1 }
        g...
      }
    `)).toThrow(mixed('@go'));
  });

  it("a bare return: '()'", () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @go = (c Boolean) -> {
        if (c) { return }
        g...
      }
    `)).toThrow(mixed('@go'));
  });

  it('a lambda bound to a name', () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @go = (c Boolean) -> {
        h = () -> {
          if (c) { return 1 }
          g...
        }
        return 1
      }
    `)).toThrow(mixed('h'));
  });

  it("named silent, a bare return and a lone if's silent branch are its paths", () => {
    expect(() => compileTree(`
      n *Integer = 0
      g. = { n <- n + 1 }
      @go. = (c Boolean) -> {
        if (c) { return }
        g...
      }
      @lone. = (c Boolean) -> {
        if (c) { g... }
      }
    `)).not.toThrow();
  });
});

// A lone \`if\` (no \`else\`) written last is no value: the body replies \`()\` on every path, whether
// its branch runs or not, and whatever the branch gives.
describe("a lone if written last replies '()'", () => {
  const tree = compileTree(String.raw`
    @empty = { if (false) {} }
    @bind = (c Boolean) -> {
      if (c) { x = 1 }
    }
    @value = () -> { if (false) 123 }
    @chosen = (c Boolean) -> { if (c) 1 else 2 }
  `);

  it("it stands as a guard does, the body's empty reply after it", () => {
    for (const name of ['@empty', '@bind', '@value']) expect(functionIn(tree, name).body.at(-1)).toEqual(expect.objectContaining({ type: 'Reply', fields: [] }));
  });

  it("each replies '()'; an if with an else is the body's value", () => {
    expect(printContract(functionIn(tree, '@empty'))).toBe('@empty replies null, () -> (), as a value () -> ()');
    expect(printContract(functionIn(tree, '@bind'))).toBe('@bind replies null, (Boolean) -> (), as a value (Boolean) -> ()');
    expect(printContract(functionIn(tree, '@value'))).toBe('@value replies null, () -> (), as a value () -> ()');
    expect(printContract(functionIn(tree, '@chosen'))).toBe('@chosen replies ["Integer"], (Boolean) -> (Integer), as a value (Boolean) -> (Integer)');
  });

  it('a lone if with a value anywhere else is a value nothing uses', () => {
    expect(() => compileTree(`
      @go = (c Boolean) -> {
        if (c) 123
        return 1
      }
    `)).toThrow("'123' is a value, and nothing uses it: bind it, return it, or remove it");
  });
});

// An \`over\` maps each element to its function's value, and a silent function gives none: its
// \`over\` is only a statement, its value unused (src/validate.js refuseSilentMaps).
describe("an over of a silent function", () => {
  const box = `
    Box = () -> *{
      c *Integer = 0
      @q. = { c <- c + 1 }
    }
  `;
  const refusal = "'over' maps each element to its function's value, and this function is silent: it gives none. Use the 'over' as a statement, or give its function a value";

  it('as a statement', () => {
    expect(() => compileTree(box + `
      @go = {
        b = Box()
        over([1, 2]) (a) -> { b.q... }
        return 1
      }
      @quiet. = {
        b = Box()
        over([1, 2]) (a) -> { b.q... }
      }
    `)).not.toThrow();
  });

  it('bound — compile error', () => {
    expect(() => compileTree(box + `
      @go = {
        b = Box()
        xs = over([1, 2]) (a) -> { b.q... }
        return 1
      }
    `)).toThrow(refusal);
  });

  it("written last, the body's value — compile error", () => {
    expect(() => compileTree(box + `
      @go = {
        b = Box()
        over([1, 2]) (a) -> { b.q... }
      }
    `)).toThrow(refusal);
  });

  it("returned, in a class's function — compile error", () => {
    expect(() => compileTree(box + `
      C = () -> *{
        @f = {
          b = Box()
          return over([1, 2]) (a) -> { b.q... }
        }
      }
      @go = 1
    `)).toThrow(refusal);
  });

  it("an arg — compile error", () => {
    expect(() => compileTree(box + `
      @go = {
        b = Box()
        return List.size(over([1, 2]) (a) -> { b.q... })
      }
    `)).toThrow(refusal);
  });
});

// A lone `if` written last that returns replies there, and `()` falling through: it stands as a
// guard does, the body's empty reply after it, a lambda's as a function's (notes/a-silent-tail-2026-12-28.md, 8).
describe("a lone if written last that returns", () => {
  const tree = compileTree(`
    @one = (c Boolean) -> { if (c) { return 1 } }
    @go = (c Boolean) -> {
      f = (k Boolean) -> { if (k) { return 5 } }
      return f(c)
    }
  `);

  it("replies its return's value or '()': a function's, and a lambda's", () => {
    expect(printContract(functionIn(tree, '@one'))).toBe('@one replies null, (Boolean) -> (Integer) | (), as a value (Boolean) -> (Integer) | ()');
    const lambda = functionIn(tree, '@go').body.find(s => s.value?.type === 'Function').value;
    expect(lambda.ty).toEqual(['%f', { args: ['Boolean'], re: ['%or', 'Integer', []], writes: false }]);
    expect(lambda.body.at(-1)).toEqual(expect.objectContaining({ type: 'Return', fields: [] }));
  });

  it("a declared reply '()' isn't one of is refused: a function's, and a lambda's", () => {
    const refusal = "declares its reply, and ends on an 'if' with no final 'else', which gives no value: falling through it, it replies '()'. Add an 'else', or a 'return' after the 'if'";
    expect(() => compileTree(`
      @go = (c Boolean) : Integer | null -> { if (c) { 5 } }
    `)).toThrow(`'@go' ${refusal}`);
    expect(() => compileTree(`
      @go = {
        f = (c Boolean) : Integer -> { if (c) { return 5 } }
        return f(true)
      }
    `)).toThrow(`This function ${refusal}`);
  });
});

// A lambda given as an arg is judged by its type against its slot's, its reply included: one
// replying `()` where a value is wanted is refused, as a named function's is.
// An \`if … else if …\` with no final \`else\` is a lone \`if\`: its returns replied, \`()\` falling
// through, and a declared reply \`()\` isn't one of refused (notes/a-silent-tail-2026-12-28.md, 8).
describe("an else-if chain with no final else, written last", () => {
  const tree = compileTree(`
    n *Integer = 1
    @one = (c Boolean) -> { if (c) { return 1 } else if (n == 1) { return 2 } }
    @go = (c Boolean) -> {
      f = (k Boolean) -> { if (k) { return 5 } else if (n == 1) { return 6 } }
      return f(c)
    }
  `);

  it("replies its returns' values or '()': a function's, and a lambda's", () => {
    expect(printContract(functionIn(tree, '@one'))).toBe('@one replies null, (Boolean) -> (Integer) | (), as a value (Boolean) -> (Integer) | (), replays on n');
    const lambda = functionIn(tree, '@go').body.find(s => s.value?.type === 'Function').value;
    expect(lambda.ty).toEqual(['%f', { args: ['Boolean'], re: ['%or', 'Integer', []], writes: false }]);
    expect(lambda.body.at(-1)).toEqual(expect.objectContaining({ type: 'Return', fields: [] }));
  });

  it("a declared reply '()' isn't one of is refused", () => {
    expect(() => compileTree(`
      n *Integer = 1
      @go = (c Boolean) : Integer -> { if (c) { 1 } else if (n == 2) { 2 } }
    `)).toThrow("'@go' declares its reply, and ends on an 'if' with no final 'else'");
  });
});

describe("a lambda given where a reply is wanted", () => {
  it("replying '()' is refused", () => {
    expect(() => compileTree(`
      f = (k () -> (Integer)) -> { return k() }
      @go = { return f(() -> {}) }
    `)).toThrow("'f()' positional arg 1: '() -> ()' is not assignable to '() -> (Integer)'");
  });

  it('replying another type is refused; one of the type is not', () => {
    expect(() => compileTree(`
      f = (k () -> (Integer)) -> { return k() }
      @go = { return f(() -> "a") }
    `)).toThrow("is not assignable to '() -> (Integer)'");
    expect(() => compileTree(`
      f = (k (Integer) -> (Integer)) -> { return k(2) }
      @go = { return f(x -> x + 1) }
    `)).not.toThrow();
  });
});

// An `if` used as a value a branch of which ends on a silent call: that branch gives no value.
describe("an if used as a value, with a silent branch", () => {
  const box = `
    Box = () -> *{
      c *Integer = 0
      @q. = { c <- c + 1 }
    }
    b = Box()
  `;
  const refusal = "This 'if' is used as a value, and a branch of it ends on a silent call, which gives none";

  it('returned, or bound: refused', () => {
    expect(() => compileTree(box + `
      @go! = (c Boolean) -> { return if (c) { b.q... } else { 1 } }
    `)).toThrow(refusal);
    expect(() => compileTree(box + `
      @go! = (c Boolean) -> {
        x = if (c) { b.q... } else { 1 }
        return x
      }
    `)).toThrow(refusal);
  });

  it('as a statement: not', () => {
    expect(() => compileTree(box + `
      @go! = (c Boolean) -> {
        if (c) { b.q... } else { b.q... }
        return 1
      }
      @quiet. = (c Boolean) -> { if (c) { b.q... } else { b.q... } }
    `)).not.toThrow();
  });
});
