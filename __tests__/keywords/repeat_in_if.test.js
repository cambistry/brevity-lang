import { expectBehavior } from '../helpers.js';

// A loop is a statement like any other in an `if`'s block, as are a cell, a destructure, a list
// destructure and a launch of the actor's own function.

const script = `
  x *Integer = 0

  @go = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      repeat while k < n { k <- k + 1 }
    }
    return r: k
  end @go

  @either = (n Integer) -->
    k *Integer = 0
    if n > 5 {
      repeat while k < 5 { k <- k + 1 }
    } else {
      repeat while k < n { k <- k + 2 }
    }
    return r: k
  end @either

  @nested = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      if n < 10 {
        repeat while k < n { k <- k + 1 }
      }
    }
    return r: k
  end @nested

  @valued = (n Integer) -->
    k *Integer = 0
    r = if n > 0 {
      repeat while k < n { k <- k + 1 }
      k * 10
    } else { 0 }
    return :r
  end @valued

  @firstOver = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      repeat while k < 100 {
        k <- k + 1
        if k * k > n { return r: k }
      }
    }
    return r: 0
  end @firstOver

  @drain! = (n Integer) -->
    x <- n
    if n > 0 {
      repeat while x > 0 { x <- x - 1 }
    }
    return :x
  end @drain!

  @counted = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      p *Integer = n
      repeat while p > 0 {
        p <- p - 1
        k <- k + 1
      }
    }
    return r: k
  end @counted

  @parts = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      a, :d = pair(n)
      o = (a, d: d * 10)
      b, :d = o
      k <- b + d
    }
    v Integer = if n > 1 {
      c, :d = pair(n)
      c + d
    } else { 0 }
    return r: k, :v
  end @parts

  pair = (n Integer) -->
    return n, d: 2
  end pair

  @listed = (n Integer) -->
    k *Integer = 0
    if n > 0 {
      [a, b] = [n, 2]
      k <- a + b
    }
    return r: k
  end @listed

  ticks *Integer = 0
  @launch! = (n Integer) -->
    if n > 0 {
      @tick...
    }
  end @launch!
  @tick. = () -->
    ticks <- ticks + 1
  end @tick.
  @ticked = () -->
    t Integer = ticks
    return r: t
  end @ticked
`;

describe('repeat while — in an if block', () => {
  it('runs the loop when the condition holds', async () => {
    await expectBehavior(script, { input: { id: '1', op: [[3], 'go'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '1', re: [{ r: 3 }], to: 'c' }) });
  });

  it('skips the loop when it does not', async () => {
    await expectBehavior(script, { input: { id: '2', op: [[0], 'go'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '2', re: [{ r: 0 }], to: 'c' }) });
  });

  it('runs the then branch loop', async () => {
    await expectBehavior(script, { input: { id: '3', op: [[8], 'either'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '3', re: [{ r: 5 }], to: 'c' }) });
  });

  it('runs the else branch loop', async () => {
    await expectBehavior(script, { input: { id: '4', op: [[3], 'either'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '4', re: [{ r: 4 }], to: 'c' }) });
  });

  it('runs a loop in a nested if', async () => {
    await expectBehavior(script, { input: { id: '5', op: [[4], 'nested'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '5', re: [{ r: 4 }], to: 'c' }) });
  });

  it('gives the branch value after the loop', async () => {
    await expectBehavior(script, { input: { id: '6', op: [[2], 'valued'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '6', re: [{ r: 20 }], to: 'c' }) });
  });

  it('returns from inside the loop', async () => {
    await expectBehavior(script, { input: { id: '7', op: [[10], 'firstOver'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '7', re: [{ r: 4 }], to: 'c' }) });
  });

  it('drains a state ref', async () => {
    await expectBehavior(script, { input: { id: '8', op: [[4], 'drain!'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '8', re: [{ x: 0 }], to: 'c' }) });
  });

  it('counts down a cell the block declares', async () => {
    await expectBehavior(script, { input: { id: '9', op: [[3], 'counted'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '9', re: [{ r: 3 }], to: 'c' }) });
  });

  it('takes a reply and a local apart', async () => {
    await expectBehavior(script, { input: { id: '10', op: [[4], 'parts'], ty: [['Integer']], from: 'c' } }, { output: expect.objectContaining({ id: '10', re: [{ r: 24, v: 6 }], to: 'c' }) });
  });
});

describe("an 'if' block's statements", () => {
  it('takes a list apart', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'listed'], ty: [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ r: 7 }], to: 'c' }) },
      { input: { id: '2', op: [[0], 'listed'], ty: [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [{ r: 0 }], to: 'c' }) },
    );
  });

  it('launches its own function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'launch!'], ty: [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: [[0], 'launch!'], ty: [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: 'ticked', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [{ r: 1 }], to: 'c' }) },
    );
  });
});
