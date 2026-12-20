import { expectBehavior } from '../helpers.js';

// A class function's own names (a destructure's, a bind's, a param's) are its locals, read
// where they are, beside a file binding of the same name: never the file's.

describe('a class function\'s locals beside a file binding of the name', () => {
  const script = String.raw`
    pair = () -> { return 1, 2 }
    Box = () -> *{ @get = { return 20 } }
    b = Box()
    k = Box()
    y = Box()

    Run = () -> *{
      @destructured = {
        a Integer, b Integer = pair()
        return a + b
      }
      @bound = {
        b Integer = 5
        return b + 1
      }
      @param = (k Integer) -> { return k + 2 }
      @listed = {
        [x, y] = [3, 4]
        return x + y
      }
      @inLambda = {
        f = () -> {
          a Integer, b Integer = pair()
          return a + b
        }
        r Integer = f()
        return r
      }
      @guarded = (n Integer) -> {
        a Integer, b Integer = pair()
        if n > 0 { return b }
        return a
      }
      @file = {
        v Integer = b.get()
        return v
      }
    }

    @run = {
      r = Run()
      d Integer = r.destructured()
      n Integer = r.bound()
      p Integer = r.param(7)
      f Integer = r.file()
      return d, n, p, f
    }
    @more = {
      r = Run()
      l Integer = r.listed()
      m Integer = r.inLambda()
      g Integer = r.guarded(1)
      return l, m, g
    }
  `;

  it('a destructured name, a bound one and a param are the function\'s; the file\'s is read by its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'run', fr: 'c' } },
      { output: { id: '1', re: [3, 6, 9, 20], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a list destructure\'s names, and a destructure in a lambda and before a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'more', fr: 'c' } },
      { output: { id: '1', re: [7, 3, 2], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });
});
