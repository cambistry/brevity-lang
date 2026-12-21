import { expectBehavior } from '../helpers.js';

// A body's cell (`m *Integer = 0`), written by a lambda the body passes: the write is the cell's,
// read back by the body once the call returns, and the lambda's tag says it writes. One that reads
// it reads it where it is; one written in another reaches it too.
describe("a body's cell written by a function it passes", () => {
  const script = `
    fire! = (f () => ()) -> { f() }
    look = (f () -> (Integer)) : Integer -> { return f() }
    twice! = (f () => ()) -> {
      f()
      f()
    }
    @lamCell! = {
      m *Integer = 0
      fire!(() -> { m <- 2 })
      return m
    }
    @readsIt! = {
      m *Integer = 1
      twice!(() -> { m <- m * 3 })
      return m
    }
    @reads = {
      m *Integer = 4
      return look(() -> m + 1)
    }
    @nested! = {
      m *Integer = 0
      fire!(() -> { fire!(() -> { m <- 6 }) })
      return m
    }
  `;

  it('holds what it wrote, and what it read and wrote again', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lamCell!', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'readsIt!', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'reads', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'nested!', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } });
  });
});
