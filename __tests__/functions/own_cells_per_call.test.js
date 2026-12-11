import { expectBehavior } from '../helpers.js';

// A function's own cells are its call's: a function it calls that declares a cell of the same
// name, or itself called again, leaves the caller's as it was (kanban/bv/model/lists.bv's
// `unlist!`, whose `i` a called function's loop counter reset).

const script = `
  count *Integer = 0
  inner! = {
    i *Integer = 0
    repeat while i < 2 {
      i <- i + 1
      count <- count + 1
    }
  }
  @outer! = {
    i *Integer = 0
    n *Integer = 0
    repeat while i < 3 {
      inner!
      n <- n + 1
      i <- i + 1
    }
    return n
  }
  depth! = (k Integer) -> {
    mine *Integer = k
    if k > 0 { depth!(k - 1) }
    count <- count + mine
  }
  @sumDown! = (k Integer) -> {
    count <- 0
    depth!(k)
    c Integer = count
    return c
  }
`;

describe('a function\'s own cells', () => {
  it('a called function\'s cell of the same name leaves the caller\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'outer!', from: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('each call of a recursive function has its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [3, 'sumDown!'], ty: ['Integer'], from: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});

const places = `
  Counter = *() -> {
    count *Integer = 0
    inner! = {
      i *Integer = 0
      repeat while i < 2 {
        i <- i + 1
        count <- count + 1
      }
    }
    @outer! = {
      i *Integer = 0
      n *Integer = 0
      repeat while i < 3 {
        inner!
        n <- n + 1
        i <- i + 1
      }
      return n
    }
  }
  @inClass = {
    c = Counter()
    n Integer = c.outer!()
    return n
  }
  @viaLambda = {
    f = () -> {
      j *Integer = 0
      repeat while j < 2 {
        j <- j + 1
      }
      return j
    }
    i *Integer = 0
    n *Integer = 0
    repeat while i < 3 {
      n <- n + f()
      i <- i + 1
    }
    return n
  }
`;

describe('a function\'s own cells, in a class and a lambda', () => {
  it('a class\'s function calling one of its own', async () => {
    await expectBehavior(places,
      { input: { id: '1', op: 'inClass', from: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda returning its own cell, called in a cell\'s new value', async () => {
    await expectBehavior(places,
      { input: { id: '1', op: 'viaLambda', from: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});
