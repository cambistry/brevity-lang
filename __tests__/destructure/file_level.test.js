import { expectBehavior } from '../helpers.js';

// A destructure at the top of a file binds each name as a cell, as `a = f()` does: the
// value taken apart once, as the file's actor is made, and each name read by its functions.

const script = `
  f = (k Integer) -> { return k, k + 1 }
  a *Integer, n Integer = f(1)
  [x Integer, y Integer] = [10, 20]
  key: v Integer = (key: 5)
  ...p = (1, k: "a")
  m, :k = p
  @get = { a + n + x + y + v }
  @setA. = (z Integer) -> { a <- z }
  @getA = { a }
  @fromLocal = { return m, k }
`;

describe('a destructure at file level', () => {
  it('binds each name as a cell, read by the file\'s functions', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', re: 38, ty: 'Integer', to: 'c' } },
    );
  });

  it('each is a cell of its own: a write to one is read back, the others as they were', async () => {
    await expectBehavior(script,
      { input: { op: { 'setA.': 7 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '1', op: 'getA', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 44, ty: 'Integer', to: 'c' } },
    );
  });

  it('a name holding a tuple, taken apart untyped, gives each its slot\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromLocal', fr: 'c' } },
      { output: { id: '1', re: [1, 'a'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });
});

// A file's binding of several values, destructured in a class's function, is read from the file
// (src/outer_reads.js), as any of its names is there.
describe("a file binding destructured in a class's function", () => {
  const script = `
    dbl = (x Integer) -> x * 2
    inc = (x Integer) -> x + 1
    pairFile = (&dbl, &inc)
    ...nums = (1, 2)
    K = () -> *{
      @pair = (n Integer) -> {
        a, b = pairFile
        return a(n) + b(n)
      }
      @sum = {
        a, b = nums
        return a + b
      }
    }
    kk = K()
    @inClassPair = (n Integer) -> { return kk.pair(n) }
    @inClassSum = { return kk.sum() }
    @filePair = (n Integer) -> {
      a, b = pairFile
      return a(n) + b(n)
    }
  `;

  it('takes a pair of functions apart', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inClassPair: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });

  it('takes a pair of values apart', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClassSum', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('takes the same pair apart in the file\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { filePair: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
