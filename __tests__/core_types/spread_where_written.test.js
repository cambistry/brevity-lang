import { expectBehavior } from '../helpers.js';

// A spread's call runs where it's written: in order with the args beside it, and only when it's
// reached (a loop's condition each time round; `??`, `and` and `or` not past their left side).
// The pipe's left side, the same (notes/several-values-take-the-spread-2026-12-28.md).
describe("a spread's call runs where it's written — runtime", () => {
  const script = `
    n *Integer = 0
    add = (a Integer, k: Integer) -> a + k
    f3 = (a Integer, b Integer, k: Integer) -> a * 100 + b
    wr! = () : (Integer, k: Integer) -> { n <- n + 1; return n, k: 5 }
    w2! = () : Integer -> { n <- n * 10; return n }
    wp! = () : (Integer, Integer) -> { n <- n + 1; return n, n }
    @reset! = { n <- 0 }
    @loop! = {
      i *Integer = 0
      repeat while (add(...wr!()) < 9) { i <- i + 1 }
      return i, n: n
    }
    @fallback! = (m Integer?) -> {
      x = m ?? add(...wr!())
      return x, n: n
    }
    @pipedFallback! = (m Integer?) -> {
      x = m ?? (wr!() |> add)
      return x, n: n
    }
    @both! = (c Boolean) -> {
      b = c and add(...wr!()) == 6
      return b, n: n
    }
    @either! = (c Boolean) -> {
      b = c or (wr!() |> add) == 6
      return b, n: n
    }
    @order! = { return f3(w2!(), ...wr!()) }
    @listed! = { xs List[Integer] = [w2!(), ...wp!()]; return xs }
    @replied! = { return w2!(), ...wr!() }
  `;

  it("a loop's condition calls it each time round", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reset!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'loop!', fr: 'c' } },
      { output: { id: '2', re: [3, { n: 4 }], ty: ['Integer', { n: 'Integer' }], to: 'c' } },
    );
  });

  it("`??`, `and` and `or` call it only past their left side", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reset!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'fallback!': 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [4, { n: 0 }], ty: ['Integer', { n: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: { 'pipedFallback!': 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [4, { n: 0 }], ty: ['Integer', { n: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: { 'both!': false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [false, { n: 0 }], ty: ['Boolean', { n: 'Integer' }], to: 'c' } },
      { input: { id: '5', op: { 'either!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '5', re: [true, { n: 0 }], ty: ['Boolean', { n: 'Integer' }], to: 'c' } },
      { input: { id: '6', op: { 'fallback!': null }, ty: 'null', fr: 'c' } },
      { output: { id: '6', re: [6, { n: 1 }], ty: ['Integer', { n: 'Integer' }], to: 'c' } },
      { input: { id: '7', op: { 'both!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '7', re: [false, { n: 2 }], ty: ['Boolean', { n: 'Integer' }], to: 'c' } },
    );
  });

  it('beside other args, in a List and among a reply\'s fields: in the order written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reset!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'order!', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'reset!', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', op: 'listed!', fr: 'c' } },
      { output: { id: '4', re: [0, 1, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: 'reset!', fr: 'c' } },
      { output: { id: '5', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '6', op: 'replied!', fr: 'c' } },
      { output: { id: '6', re: [0, 1, { k: 5 }], ty: ['Integer', 'Integer', { k: 'Integer' }], to: 'c' } },
    );
  });
});
