import { expectBehavior } from '../helpers.js';

// A lambda written in a tuple is a function value there, as one in a List or given as an arg is:
// taken apart, it's called as the function, what it captures read as it was made.
describe('a lambda in a tuple, taken apart and called', () => {
  const script = `
    @three = (n Integer) -> {
      ...t = (() -> 1, 2)
      a, b = t
      return a() + b
    }
    @named = (n Integer) -> {
      ...t = (n, add: (x Integer) -> x + 1)
      m, :add = t
      return add(m)
    }
    @captured = (n Integer) -> {
      ...t = (() -> n * 10, 1)
      g, k = t
      return g() + k
    }
  `;

  it('positional, named, and capturing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { three: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { named: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { captured: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 21, ty: 'Integer', to: 'c' } },
    );
  });
});
