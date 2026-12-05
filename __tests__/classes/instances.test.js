import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Each construction of a class is its own actor with its own state. (On rust
// and erlang an ordinary class used to compile to one shared state on its
// parent; see notes/session-2026-10-29-class-instances.md.)
// ═══════════════════════════════════════════════════════════════════════════════

describe('class instances — independent state', () => {
  it('two instances keep their own param values', async () => {
    await expectBehavior(`
      C = *(@n Integer) -> { @x = () -> 1 }
      @run = { a = C(1); b = C(2); x Integer = a.n(); y Integer = b.n(); return r: x * 10 + y }
    `,
      { input: { id: '1', op: 'run', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ r: 12 }] }) },
    );
  });

  it('two instances held in constructor-block cells', async () => {
    await expectBehavior(`
      C = *(@n Integer) -> { @x = () -> 1 }
      c = C(3)
      d = C(4)
      @run = { x Integer = c.n(); y Integer = d.n(); return r: x * 10 + y }
    `,
      { input: { id: '1', op: 'run', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ r: 34 }] }) },
    );
  });

  it('a list of instances', async () => {
    await expectBehavior(`
      C = *(@n Integer) -> { @x = () -> 1 }
      @run = { cs List = [C(1), C(2)]; ns List = over(cs) (c) -> { c.n() }; return r: ns }
    `,
      { input: { id: '1', op: 'run', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ r: [1, 2] }] }) },
    );
  });
});

describe('class instances — a writer\'s reply written to a cell', () => {
  const script = `
    Counter = *(start Integer) -> {
      n *Integer = start
      @bump! = (by Integer) : Integer -> {
        n <- n + by
        n
      }
    }
    Once = *(start Integer) -> {
      n *Integer = start
      @bump! = (by Integer) : Integer -> {
        n <- n + by
        n
      }
    }
    c = Counter(0)
    d = Counter(100)
    o = Once(7)
    @run! = (times Integer) -> {
      last *Integer = 0
      i *Integer = 0
      repeat until i >= times {
        last <- c.bump!(1)
        last <- last + d.bump!(2)
        last <- last + o.bump!(3)
        i <- i + 1
      }
      return last
    }
  `;

  // A body of writes alone (the loop's) takes the reply as one with a bind in it does.
  it('takes the reply, built twice or once, in a body of writes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'run!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [119], ty: ['Integer'], to: 'c' } },
    );
  });
});
