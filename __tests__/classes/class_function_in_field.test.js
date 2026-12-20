import { expectBehavior } from '../helpers.js';

// A class's own function, or a lambda written in its function, held in a term's field and called
// through it, reaches the class's function: the instance's, never the file actor's.
describe('a class\'s function held in a field and called', () => {
  const script = `
    term S(Integer, g: () -> (Integer))
    term N(g: () -> (n: Integer))
    term A(g: (Integer) -> (Integer))
    K = () -> *{
      named = { return 7 }
      slot = { return n: 8 }
      twice = (x Integer) -> x * 2
      @plain = {
        s = S(0, g: &named)
        v Integer = s.g()
        return v
      }
      @destructured = {
        s = N(g: &slot)
        :n = s.g()
        return n
      }
      @lambda = {
        s = S(0, g: () -> 9)
        v Integer = s.g()
        return v
      }
      @withArg = (k Integer) -> {
        s = A(g: &twice)
        v Integer = s.g(k)
        return v
      }
    }
    k = K()
    @plain = { return k.plain() }
    @destructured = { return k.destructured() }
    @lambda = { return k.lambda() }
    @withArg = (n Integer) -> { return k.withArg(n) }
  `;

  it('its own function, a named slot of its reply, a lambda, one taking an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plain', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'destructured', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'lambda', fr: 'c' } },
      { output: { id: '3', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { withArg: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
