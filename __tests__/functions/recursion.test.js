import { expectBehavior } from '../helpers.js';

describe('recursion', () => {
  const script = `
    drainFn = (
      a Integer
    ) -->
      b Integer = if (a > 0) drainFn(a - 1) else 0
      return b
    end drainFn
    @factorial = () -->
      fact = (n Integer) -> {
        r Integer = if (n > 1) n * fact(n - 1) as Integer else 1
      }
      result Integer = fact(5)
      return :result
    end @factorial
  `;

  it('recursive drain counts down to 0', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~drainFn': 10 }, ty: 'Integer' }, fr: 't' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 't' } },
    );
  });

  it('recursive factorial computes 5! = 120', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'factorial', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 120 }, to: 'c' } },
    );
  });
});

// A local function calling itself after a guard: the guard is met before the call, so the
// recursion ends, whether its call is bound or taken apart.
describe('a recursive local function past a guard', () => {
  const script = `
    @one = (n Integer) -> {
      fact = (k Integer) -> {
        if k <= 1 { return 1 }
        r Integer = fact(k - 1)
        return r * k
      }
      v Integer = fact(n)
      return v
    }
    @several = (n Integer) -> {
      span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)
      return (x, y)
    }
  `;

  it('its call bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { one: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 24, ty: 'Integer', to: 'c' } },
    );
  });

  it('its several values taken apart', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { several: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, 10], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
});

// A function calling itself past a guard and taking its reply apart: a file-level function, and
// a local lambda. Each replies, and the actor goes on answering.
describe('a function taking its own recursive reply apart', () => {
  const script = `
    span2 = (k Integer) -> {
      if (k <= 1) { return 1, 1 }
      lo, hi = span2(k - 1)
      return lo, hi + k
    }
    @fileSpan = (n Integer) -> {
      x, y = span2(n)
      return x, y
    }
    pair = () -> { return 1, 2 }
    @recur = (m Integer) -> {
      r = (c Integer) -> {
        if (c == 0) { return ...pair() }
        return ...r(c - 1)
      }
      x, y = r(m)
      return x + y
    }
  `;

  it('a file-level function and a local lambda each reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fileSpan: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 10], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { fileSpan: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, 1], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { recur: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { recur: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
