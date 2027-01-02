import { expectBehavior, compileSource } from '../helpers.js';

// Parens build a tuple wherever a value may stand (notes/tuple-is-a-form-2026-12-07.md): a comma
// or a leading name inside them makes one; `(x)` is `x`. A reply's parens are its own only when
// they close it: `(n + 1) * 2` replied groups. A name holding one is bound untyped, or
// typed by a `term`: a shape types only a function's args and reply
// (notes/a-tuple-shape-types-only-a-function-2026-12-16.md). A List's elements are values, never
// tuples (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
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
      ...o = (n, n + 1)
      ...p = (k: n)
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
    @groupedReply = (n Integer) -> (n + 1) * 2
    @konst = (1 + 2) * 3
    @sum = 1 + 2
    Kon = () -> *{
      @konst = (2 + 2) * 2
    }
    kon = Kon()
    @viaK = { return kon.konst() + 1 }
    @groupedReturn = (n Integer) -> {
      return (n + 1) * 3
    }
    @read = (n Integer) -> {
      ...o = (n, a: "x")
      ...p = (n, a: "y")
      return a: o.a, b: p.a
    }
  `;

  it('in a bind and an argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { bound: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 454, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { args: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { a: 6, b: 43 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
    );
  });

  it('in an if branch, a pipe, and (x) as x, a reply\'s included', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { chosen: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '5', op: { chosen: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '7', op: { piped: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { grouped: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: { groupedReply: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '9', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '10', op: { groupedReturn: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '10', re: 15, ty: 'Integer', to: 'c' } },
    );
  });

  // A public constant's parens are a function's only when an arrow or a reply type follows them;
  // its value, whatever it is, is typed as any value is.
  it("a public constant's leading group", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'konst', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'sum', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'viaK', fr: 'c' } },
      { output: { id: '3', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field read by name', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: { read: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: { a: 'x', b: 'y' }, ty: { a: 'Text', b: 'Text' }, to: 'c' } },
    );
  });
});

// A tuple shape types no bound name: a param, a local, a cell, an interface's param or a union's
// member, positional or named, nor a call's reply bound by `as`. A one-slot shape is its slot's
// type.
describe('a name typed by a tuple shape — compile errors', () => {
  const refused = "a name isn't typed by a tuple shape, which types a function's args and reply";

  it('a one-slot shape is its slot', () => {
    expect(() => compileSource(`
      @f = (o (Integer | Text)) -> 1
    `)).not.toThrow();
  });
});

// A term is nominal: a tuple of its shape is not one.
describe('a tuple passed to a term param — compile errors', () => {
  it('one built by the term is taken', () => {
    expect(() => compileSource(`
      term Keyed(Integer, n: Integer)
      g = (o Keyed) -> 1
      @f = { return g(Keyed(1, n: 2)) }
    `)).not.toThrow();
  });
});
