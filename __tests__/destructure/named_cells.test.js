import { expectBehavior } from '../helpers.js';

// A destructure's cell (`a *Integer`) takes its place beside named items too (`:n`, `n: m`), at file
// level and in a body, and a named item may bind a cell (`n: m *Integer`, `:q *Integer`): each name
// a cell or a value as written.
describe('a cell in a destructure beside named items', () => {
  const script = String.raw`
    f = (k Integer) -> { return k, n: k + 1 }
    g = (k Integer) -> { return k, p: k + 2 }
    h = (k Integer) -> { return k, q: k + 3 }
    a *Integer, :n = f(1)
    b Integer, n: m *Integer = f(10)
    c *Integer, :q *Integer = h(20)
    @file = { return a + n }
    @fileSet! = {
      a <- 5
      m <- 100
      q <- 7
      return a + m + b + c + q
    }
    @body = {
      x *Integer, :p = g(1)
      x <- 3
      return x + p
    }
    @bodyKey = {
      y Integer, n: z *Integer = f(1)
      z <- 9
      return y + z
    }
  `;

  it('at file level, read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'file', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('at file level, each cell written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileSet!', fr: 'c' } },
      { output: { id: '1', re: 142, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a body, beside a named item and as one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'body', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'bodyKey', fr: 'c' } },
      { output: { id: '2', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
