import { expectBehavior, compileSource } from '../helpers.js';

// A tuple held at file level, or given as a param, is taken apart as a local tuple is: its
// positional values by place, its named ones by name.

const script = `
  f = (k Integer) -> { return k, n: k + 1 }
  held (Integer, n: Integer) = f(1)
  g = (o (Integer, n: Integer)) -> {
    a Integer, n: Integer = o
    return a + n
  }
  @direct = {
    a Integer, n: Integer = held
    return a + n
  }
  @viaParam = {
    m (Integer, n: Integer) = f(10)
    v Integer = g(m)
    return v
  }
  @viaCell = {
    v Integer = g(held)
    return v
  }
`;

describe('a tuple held or given as a param, destructured', () => {
  it('held at file level', async () => {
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

  it('a param, given one held at file level', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaCell', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });
});

// A param's shape is known: a tuple of another shape is refused where it is passed.
describe('a tuple param given another shape', () => {
  it('a nested tuple is a positional value, not the named part', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> {
        a Integer, n: Integer = o
        return a + n
      }
      named = () -> { return n: 6 }
      nest = () -> {
        :n Integer = named()
        return 1, (n: n)
      }
      @nested = {
        o (Integer, (n: Integer)) = nest()
        v Integer = g(o)
        return v
      }
    `)).toThrow('is not assignable');
  });

  it('a tuple with no named part has no field to destructure', () => {
    expect(() => compileSource(`
      g = (o (Integer, n: Integer)) -> {
        a Integer, n: Integer = o
        return a + n
      }
      two = () -> { return 1, 2 }
      @unnamed = {
        o (Integer, Integer) = two()
        v Integer = g(o)
        return v
      }
    `)).toThrow('is not assignable');
  });
});
