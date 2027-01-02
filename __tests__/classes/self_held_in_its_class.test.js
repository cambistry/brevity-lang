import { expectBehavior } from '../helpers.js';

// In a class's function, `self` held by a name, or passed as an arg to a function of the actor the
// class is declared in or to a lambda of its own, is the instance: a call on it is a call on the
// instance.
describe('self held or passed in its own class', () => {
  const script = `
    Box = () -> *{
      @me = {
        s Box = self
        return s.get()
      }
      @go = { return peek(self) }
      @viaLambda = {
        f = (b Box) -> b.get()
        return f(self)
      }
      @get = { return 7 }
    }
    peek = (b Box) -> b.get()
    @named = { return Box().me() }
    @passed = { return Box().go() }
    @lambda = { return Box().viaLambda() }
  `;

  it('is the instance, held by a name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } });
  });

  it('is the instance, passed as an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'passed', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } });
  });

  it('is the instance, passed to a lambda of its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambda', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } });
  });
});
