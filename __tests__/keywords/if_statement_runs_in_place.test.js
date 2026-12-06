import { expectBehavior } from '../helpers.js';

// An `if` standing as a statement runs in place: nothing between its statements and those
// around it waits, so a message that arrives with another doesn't run in the middle of it.
// Each handler writes its cell in a statement `if` and reads it back after; two calls that
// arrive together each read their own write.

const script = `
  n *Integer = 0
  @top! = (k Integer) -> {
    if k > 0 { n <- k }
    m Integer = n
    return m
  }
  @nested! = (k Integer) -> {
    m *Integer = 0
    if k > 0 {
      if k > 1 { n <- k }
      m <- n
    }
    return m
  }
  @looped! = (k Integer) -> {
    i *Integer = 0
    m *Integer = 0
    repeat while i < 1 {
      if k > 0 { n <- k }
      m <- n
      i <- i + 1
    }
    return m
  }
`;

describe('a statement if runs in place', () => {
  it('in a handler\'s body', async () => {
    await expectBehavior(script,
      { inputs: [
        { id: '1', op: [[1], 'top!'], ty: [['Integer']], from: 'c' },
        { id: '2', op: [[2], 'top!'], ty: [['Integer']], from: 'c' },
      ] },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in an if block', async () => {
    await expectBehavior(script,
      { inputs: [
        { id: '1', op: [[2], 'nested!'], ty: [['Integer']], from: 'c' },
        { id: '2', op: [[3], 'nested!'], ty: [['Integer']], from: 'c' },
      ] },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
      { output: { id: '2', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in a loop\'s body', async () => {
    await expectBehavior(script,
      { inputs: [
        { id: '1', op: [[1], 'looped!'], ty: [['Integer']], from: 'c' },
        { id: '2', op: [[2], 'looped!'], ty: [['Integer']], from: 'c' },
      ] },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });
});
