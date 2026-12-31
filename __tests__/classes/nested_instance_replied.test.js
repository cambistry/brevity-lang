import { expectBehavior } from '../helpers.js';

// An instance of a class nested in a class, replied out of it, reaches each actor enclosing it:
// it calls the class's function and the file's, reads their cells, from a lambda too, and writes
// them. See notes/session-2026-11-07-enclosing-actor-chain.md.
describe('an instance of a nested class, replied out', () => {
  const script = `
    total *Integer = 0
    helper = (n Integer) -> n + 1
    @W = () -> *{
      k *Integer = 10
      @f = { return k }
      In = () -> *{
        @r = { return @f() + helper(1) }
        @lam = {
          g = (x Integer) -> x + k + total + helper(x)
          return g(1)
        }
        @wr! = {
          k <- k + 1
          total <- total + 2
          return k + total
        }
      }
      @inner = { return In() }
    }
    @nested = { w = @W(); i = w.inner(); return i.r() }
    @nestedLam = { w = @W(); i = w.inner(); return i.lam() }
    @nestedWr = { w = @W(); i = w.inner(); return i.wr!() }
  `;

  it('reaches the actors enclosing it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'nestedLam', fr: 'c' } },
      { output: { id: '2', re: 13, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'nestedWr', fr: 'c' } },
      { output: { id: '3', re: 13, ty: 'Integer', to: 'c' } });
  });
});
