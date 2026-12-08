import { expectBehavior, compileSource } from '../helpers.js';

// Parens build a tuple wherever a value may stand (notes/tuple-is-a-form-2026-12-07.md): a comma
// or a leading name inside them makes one; `(x)` is `x`. A shape is a type, in a bind, a param, a
// list and a union, and a destructure of a value of one takes its entries' types.
describe('parens build a tuple', () => {
  const script = `
    sum = (o (Integer, Integer)) -> {
      a, b = o
      return a + b
    }
    named = (o (Integer, k: Integer)) -> {
      a, k: k = o
      return a * 10 + k
    }
    @bound = (n Integer) -> {
      o (Integer, Integer) = (n, n + 1)
      p (k: Integer) = (k: n)
      a, b = o
      k: k = p
      return a * 100 + b * 10 + k
    }
    @args = (n Integer) -> {
      return a: sum((n, 2)), b: named((n, k: 3))
    }
    @listed = (n Integer) -> {
      xs List[(Integer, Integer)] = [(n, 1), (2, n)]
      return xs
    }
    @chosen = (n Integer) -> {
      o (Integer, k: Integer) | null = if (n > 0) (n, k: 1) else null
      return o == null
    }
    @piped = (n Integer) -> {
      r Integer = (n, 2) |> sum
      return r
    }
    @grouped = (n Integer) -> {
      g Integer = (n) * 2
      return g
    }
    @read = (n Integer) -> {
      o = (n, a: "x")
      p (Integer, a: Text) = (n, a: "y")
      return a: o.a, b: p.a
    }
  `;

  it('in a bind and an argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'bound'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [454], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[4], 'args'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [{ a: 6, b: 43 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });

  it('in a list, an if branch, a pipe, and (x) as x', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[4], 'listed'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [[[4, 1], [2, 4]]], ty: [['%t', 'List', [['Integer', 'Integer']]]], to: 'c' } },
      { input: { id: '4', op: [[4], 'chosen'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [false], ty: ['Boolean'], to: 'c' } },
      { input: { id: '5', op: [[0], 'chosen'], ty: [['Integer']], from: 'c' } },
      { output: { id: '5', re: [true], ty: ['Boolean'], to: 'c' } },
      { input: { id: '7', op: [[4], 'piped'], ty: [['Integer']], from: 'c' } },
      { output: { id: '7', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '6', op: [[4], 'grouped'], ty: [['Integer']], from: 'c' } },
      { output: { id: '6', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a field read by name, bound with its shape or without', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: [[4], 'read'], ty: [['Integer']], from: 'c' } },
      { output: { id: '8', re: [{ a: 'x', b: 'y' }], ty: [{ a: 'Text', b: 'Text' }], to: 'c' } },
    );
  });
});

// A tuple passed to a param of a shape is checked against it, written in the call or bound first
// with no type: its shape is the literal's, and a rebind keeps it. A typed bind of it is checked too.
describe('a tuple passed to a shape param — compile errors', () => {
  it('written in the call', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> 1
      @f = { return g((1, 2)) }
    `)).toThrow("'g()' positional arg 1: '(Integer, Integer)' is not assignable to '(Integer, n: Integer)'");
  });

  it('bound first with no type', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> 1
      @f = {
        o = (1, 2)
        return g(o)
      }
    `)).toThrow("'g()' positional arg 1: '(Integer, Integer)' is not assignable to '(Integer, n: Integer)'");
  });

  it('rebound to another shape', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> 1
      @f = {
        o = (1, 2)
        o = (3, n: 4)
        return g(o)
      }
    `)).toThrow("'g()' positional arg 1: '(Integer, Integer)' is not assignable to '(Integer, n: Integer)'");
  });

  it('bound to a typed local', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> 1
      @f = {
        o = (1, 2)
        p (Integer, n: Integer) = o
        return g(p)
      }
    `)).toThrow("Cannot bind 'p (Integer, n: Integer)' to a value that is (Integer, Integer)");
  });

  it('one of its shape is taken', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> 1
      @f = {
        o = (1, n: 2)
        return g(o)
      }
    `)).not.toThrow();
  });
});
