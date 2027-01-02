import { expectBehavior } from '../helpers.js';

// A lambda in a class's function, given an instance made in its call's args (`f(One())`), as
// `Anything`: the arg is built before the lambda is called, and the lambda asks it for `Integer`.
describe('a lambda in a class given an instance as Anything', () => {
  const script = `
    One = () -> *{
      as Integer = () -> 1
    }
    K = () -> *{
      @lam = {
        f = (v Anything) -> {
          w Integer = v
          return w + 1
        }
        return f(One())
      }
    }
    k = K()
    @klam = { return k.lam() }
  `;

  it('asks the instance, in the lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'klam', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } });
  });
});
