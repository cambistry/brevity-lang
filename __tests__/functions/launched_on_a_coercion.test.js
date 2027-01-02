import { expectBehavior } from '../helpers.js';

// A launched call on a coerced actor (`(w as Box).ping()...`) is a statement, in a handler and in a
// lambda alike: run in process when the actor is this program's, so the read after it sees its write.
describe('a launched call on a coerced actor', () => {
  const script = `
    Box = () -> *{
      k *Integer = 0
      @ping. = { k <- k + 10 }
      @k = { return k }
    }
    @bare = (an Anything) -> { return an }
    @inLambda! = {
      b = Box()
      f! = () -> {
        w = @bare(b)
        (w as Box).ping()...
        return (w as Box).k()
      }
      return f!()
    }
    @inHandler! = {
      b = Box()
      w = @bare(b)
      (w as Box).ping()...
      return (w as Box).k()
    }
  `;

  it('runs in process, in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda!', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } });
  });

  it('runs in process, in a handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inHandler!', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } });
  });
});
