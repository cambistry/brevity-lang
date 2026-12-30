import { expectBehavior } from '../helpers.js';

// An `over` standing as a statement runs its function for its effects: a `return` in it ends that
// element's run, a launch of an own silent function is sent. A lambda's guard followed by a bind:
// the bind's value replied past it. A local writer ending on a lone `if`,
// and one firing itself in it, reply self.
describe("an over's function and a writer's lone if", () => {
  const script = `
    n *Integer = 0
    total *Integer = 0
    g. = { n <- n + 1 }
    note. = (k Integer) -> { n <- n + k }
    @n = { return n }
    @unused = {
      over([1, 2]) (a Integer) -> { if (a == 1) { return }; x = a }
      return 1
    }
    @launch! = {
      over([1, 2]) (a) -> { g... }
    }
    @overValue! = {
      over([1, 2, 3]) (a Integer) -> {
        if (a == 2) { return 9 }
        n <- n + a
      }
      return n
    }
    @lam = (x Integer) -> {
      f = (z Integer) -> {
        if (z > 0) { return 1 }
        w = z * 4
      }
      return f(x)
    }
    @over! = {
      over([1, 2]) (k Integer) -> { note(k + 100)... }
      return 0
    }
    @go! = (m Integer) -> {
      h! = (k Integer) -> {
        total <- total + k
        if (k > 1) { total <- total + 1 }
      }
      h!(m)
      return total
    }
    @rec! = (m Integer) -> {
      f! = (k Integer) -> {
        total <- total + k
        if (k > 1) { f!(k - 1) }
      }
      f!(m)
      return total
    }
  `;

  it("a return ends an element's run, and a launch is sent", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'unused', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'launch!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'n', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'over!', fr: 'c' } },
      { output: { id: '4', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'n', fr: 'c' } },
      { output: { id: '5', re: 205, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'overValue!', fr: 'c' } },
      { output: { id: '6', re: 209, ty: 'Integer', to: 'c' } },
    );
  });

  it("a lambda's guard, what follows it a bind", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lam: -1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: -4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { lam: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it("a writer's lone if runs, its own call in it too", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'go!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'rec!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});

// A function param's reply forwarded whole, from an `if` and past a guard.
describe("a function param's reply forwarded from an if or past a guard", () => {
  const script = `
    st = (x Integer) -> { return x, k: x }
    rg = (f (Integer) -> (Integer, k: Integer), c Boolean) -> { return ...if (c) f(1) else f(2) }
    rg2 = (f (Integer) -> (Integer, k: Integer), c Boolean) -> {
      if (c) { return ...f(1) }
      return ...f(2)
    }
    @fromIf = (c Boolean) -> { return ...rg(&st, c) }
    @pastGuard = (c Boolean) -> { return ...rg2(&st, c) }
  `;

  it('replies the reply whole, each path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fromIf: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 1 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: { fromIf: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [2, { k: 2 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: { pastGuard: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: [1, { k: 1 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: { pastGuard: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [2, { k: 2 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
    );
  });
});
