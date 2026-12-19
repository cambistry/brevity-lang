import { expectBehavior, compileSource } from '../helpers.js';

// A function taken from a List is the function or null: a guard rules null out, and the call is
// typed by the function's signature. An untyped bind of a List is a List, read by its index.
describe('a call of a function taken from a List', () => {
  const script = `
    f = (x Integer) -> x * 2
    h = (x Integer) -> x + 100
    @exit = (n Integer) -> {
      xs = [&f, &h]
      g = List.at(xs, 1)
      if (g == null) { return 0 }
      r Integer = g(n)
      return r
    }
    @inside = (n Integer) -> {
      xs = [&f, &h]
      g = xs[0]
      if (g) { return g(n) }
      return 0
    }
    @missing = (n Integer) -> {
      xs = [&f]
      g = List.at(xs, 3)
      if (not g) { return -1 }
      return g(n)
    }
    @element = (n Integer) -> {
      xs = [n, 7]
      return xs[1] ?? 0
    }
    @inLambda = (n Integer) -> {
      pick = (m Integer) -> {
        xs List[Integer] = [m, 7]
        return xs[0] ?? 0
      }
      return pick(n), pick(n) + 1
    }
  `;

  it('after an early exit on null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { exit: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 105, ty: 'Integer', to: 'c' } },
    );
  });

  it('inside a guard, by its index', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inside: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });

  it('none at the index', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { missing: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: -1, ty: 'Integer', to: 'c' } },
    );
  });

  it("an untyped List's element, by its index", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { element: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it("a List's element or its default, in a lambda: its value and in arithmetic", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inLambda: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 6], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('is refused unguarded: it may be null', () => {
    expect(() => compileSource(`
      f = (x Integer) -> x * 2
      @called = (n Integer) -> {
        xs = [&f, &f]
        g = List.at(xs, 1)
        r Integer = g(n)
        return r
      }
    `)).toThrow("'g' may be null, so a call through it is guarded: 'if (g) { … }'");
  });
});
