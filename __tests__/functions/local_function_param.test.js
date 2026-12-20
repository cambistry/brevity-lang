import { expectBehavior } from '../helpers.js';

// A local function's function-typed param, given a lambda or one of the actor's functions, is
// called as that function: in the local's value, and in a bind of its body. A lambda reading its
// handler's names reads them wherever it's called.
describe('a function given to a local function\'s function param', () => {
  const script = `
    f = (x Integer) -> x * 3
    @lambdaArg = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> h(n)
      return g((x Integer) -> x + 100, k)
    }
    @ownArg = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> h(n)
      return g(&f, k)
    }
    @captured = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> {
        r Integer = h(n)
        return r + 1
      }
      return g((x Integer) -> x + k, 10)
    }
    mapAll = (h (Integer) -> (Integer), n Integer) -> List.map([n], &h)
    @passOn = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> List.map([n], &h)
      return g((x Integer) -> x + 1, k), g(&f, k), mapAll((x Integer) -> x + 1, k), mapAll(&f, k)
    }
    keep = (p (Integer) -> (Boolean), n Integer) -> List.filter([n, n + 1], &p)
    first = (p (Integer) -> (Boolean), n Integer) -> List.find([n, n + 1], &p)
    @picked = (k Integer) -> {
      a = keep((x Integer) -> x > 4, k)
      b = first((x Integer) -> x > 4, k)
      return a, b
    }
    @nested = (n Integer) -> {
      g = (h (Integer) -> (Integer), k Integer) -> {
        inner = (m Integer) -> List.map([m], &h)
        return inner(k)
      }
      return g((x Integer) -> x, n)
    }
    add = (a Integer, b Integer) -> a + b
    @foldOn = (k Integer) -> {
      g = (h (Integer, Integer) -> (Integer), n Integer) -> {
        r Integer = reduce(0, [n, n], &h)
        return r
      }
      return g((a Integer, b Integer) -> a * 10 + b, k), g(&add, k)
    }
    deep = (p (Integer) -> (Boolean), k Integer) -> {
      inner = (m Integer) -> List.filter([m, m + 1], &p)
      return inner(k)
    }
    called = (p (Integer) -> (Boolean), k Integer) -> p(k + 1)
    @handlerNames = (n Integer) -> {
      return deep((x Integer) -> x > n, n), called((x Integer) -> x > n, n), keep((x Integer) -> x > n, n)
    }
  `;

  it('called in its value and in a bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lambdaArg: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 104, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { ownArg: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { captured: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 16, ty: 'Integer', to: 'c' } },
    );
  });

  it('passed on to a List function, a map, a reduce, a filter and a find: a lambda and the actor\'s own, by a local function and the actor\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { passOn: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 12, 5, 12], ty: [['%t', 'List', 'Integer'], ['%t', 'List', 'Integer'], ['%t', 'List', 'Integer'], ['%t', 'List', 'Integer']], to: 'c' } },
      { input: { id: '2', op: { foldOn: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [44, 8], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { picked: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [5, 5], ty: [['%t', 'List', 'Integer'], 'Integer'], to: 'c' } },
    );
  });

  it('a lambda reading its handler\'s param, given to the file\'s function: passed on by a local function, called, and passed on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { handlerNames: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [4, true, 4], ty: [['%t', 'List', 'Integer'], 'Boolean', ['%t', 'List', 'Integer']], to: 'c' } },
    );
  });

  it('passed on to a List function by a lambda in the local function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { nested: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: ['%t', 'List', 'Integer'], to: 'c' } },
    );
  });
});
