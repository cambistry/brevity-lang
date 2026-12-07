import { expectBehavior } from '../helpers.js';

// An Object held in a cell, or given as a param, is taken apart as a local Object is: its
// positional values by place, its named ones by name.

const script = `
  f = (k Integer) -> { return k, n: k + 1 }
  held Object = f(1)
  g = (o Object) -> {
    a Integer, n: Integer = o
    return a + n
  }
  @direct = {
    a Integer, n: Integer = held
    return a + n
  }
  @viaParam = {
    m Object = f(10)
    v Integer = g(m)
    return v
  }
  @viaCell = {
    v Integer = g(held)
    return v
  }
  named = () -> { return n: 6 }
  nest = () -> {
    i Object = named()
    return 1, i
  }
  two = () -> { return 1, 2 }
  @nested = {
    o Object = nest()
    v Integer = g(o)
    return v
  }
  @unnamed = {
    o Object = two()
    v Integer = g(o)
    return v
  }
`;

describe('an Object cell or param, destructured', () => {
  it('a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a param, given a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaParam', from: 'c' } },
      { output: { id: '1', re: [21], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a param, given a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCell', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a nested Object is a positional value, not the named part', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', ex: { nested: 'error' }, to: 'c' } },
    );
  });

  it('an Object with no named part has no field to destructure', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'unnamed', from: 'c' } },
      { output: { id: '1', ex: { unnamed: 'error' }, to: 'c' } },
    );
  });
});
