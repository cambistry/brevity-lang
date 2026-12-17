import { expectBehavior, compileSource } from '../helpers.js';

// Parens build a tuple wherever a value may stand (notes/tuple-is-a-form-2026-12-07.md): a comma
// or a leading name inside them makes one; `(x)` is `x`. A name holding one is bound untyped, or
// typed by a `term`: a shape types only a function's args and reply
// (notes/a-tuple-shape-types-only-a-function-2026-12-16.md). A List's elements are values, never
// tuples (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md).
describe('parens build a tuple', () => {
  const script = `
    term Pair(Integer, Integer)
    term Keyed(Integer, k: Integer)
    sum = (o Pair) -> {
      a, b = ...o
      return a + b
    }
    named = (o Keyed) -> {
      a, k: k = ...o
      return a * 10 + k
    }
    @bound = (n Integer) -> {
      o = (n, n + 1)
      p = (k: n)
      a, b = o
      k: k = p
      return a * 100 + b * 10 + k
    }
    @args = (n Integer) -> {
      return a: sum(Pair(n, 2)), b: named(Keyed(n, k: 3))
    }
    @chosen = (n Integer) -> {
      o Keyed | null = if (n > 0) Keyed(n, k: 1) else null
      return o == null
    }
    @piped = (n Integer) -> {
      r Integer = Pair(n, 2) |> sum
      return r
    }
    @grouped = (n Integer) -> {
      g Integer = (n) * 2
      return g
    }
    @read = (n Integer) -> {
      o = (n, a: "x")
      p = (n, a: "y")
      return a: o.a, b: p.a
    }
  `;

  it('in a bind and an argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'bound'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 454, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[4], 'args'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { a: 6, b: 43 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
    );
  });

  it('in an if branch, a pipe, and (x) as x', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[4], 'chosen'], ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '5', op: [[0], 'chosen'], ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '7', op: [[4], 'piped'], ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: [[4], 'grouped'], ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field read by name', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: [[4], 'read'], ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: { a: 'x', b: 'y' }, ty: { a: 'Text', b: 'Text' }, to: 'c' } },
    );
  });
});

// A tuple shape types no bound name: a param, a local, a cell, an interface's param or a union's
// member, positional or named, nor a call's reply bound by `as`. A one-slot shape is its slot's
// type.
describe('a name typed by a tuple shape — compile errors', () => {
  const refused = "a name isn't typed by a tuple shape, which types a function's args and reply";

  it('a param', () => {
    expect(() => compileSource(`
      sum = (o (Integer, Integer)) -> 1
      @f = { return sum(1) }
    `)).toThrow(refused);
  });

  it('a named param', () => {
    expect(() => compileSource(`
      @f = (o (k: Integer)) -> 1
    `)).toThrow(refused);
  });

  it('a local', () => {
    expect(() => compileSource(`
      @f = (n Integer) -> {
        o (Integer, Integer) = (n, n + 1)
        return 1
      }
    `)).toThrow(refused);
  });

  it('a member of a union', () => {
    expect(() => compileSource(`
      @f = (n Integer) -> {
        o (Integer, k: Integer) | null = null
        return 1
      }
    `)).toThrow(refused);
  });

  it('a cell', () => {
    expect(() => compileSource(`
      o *(Integer, Integer) = (1, 2)
      @f = { return 1 }
    `)).toThrow(refused);
  });


  it("an interface's param", () => {
    expect(() => compileSource(`
      use Sink = "Sink" as { take (o: (Integer, Integer)) -> () }
      @f = { return 1 }
    `)).toThrow(refused);
  });

  it("a call's reply bound by as: a bind takes one value", () => {
    expect(() => compileSource(`
      two = () -> (1, 2)
      @f = {
        x = two() as (Integer, Integer)
        return ...x
      }
    `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
  });

  it('a one-slot shape is its slot', () => {
    expect(() => compileSource(`
      @f = (o (Integer | Text)) -> 1
    `)).not.toThrow();
  });
});

// A term is nominal: a tuple of its shape is not one.
describe('a tuple passed to a term param — compile errors', () => {
  it('written in the call', () => {
    expect(() => compileSource(`
      term Keyed(Integer, n: Integer)
      g = (o Keyed) -> 1
      @f = { return g((1, n: 2)) }
    `)).toThrow("'g()' positional arg 1: '(Integer, n: Integer)' is not assignable to 'Keyed'");
  });

  it('one built by the term is taken', () => {
    expect(() => compileSource(`
      term Keyed(Integer, n: Integer)
      g = (o Keyed) -> 1
      @f = { return g(Keyed(1, n: 2)) }
    `)).not.toThrow();
  });
});
