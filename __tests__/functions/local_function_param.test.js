import { expectBehavior } from '../helpers.js';

// A local function's function-typed param, given a lambda or one of the actor's functions, is
// called as that function: in the local's value, and in a bind of its body.
describe('a function given to a local function\'s function param', () => {
  const script = `
    f = (x Integer) -> x * 3
    @lambdaArg = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> h(n)
      return g((x Integer) -> x + 100, k)
    }
    @ownArg = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> h(n)
      return g(&f, k)
    }
    @captured = (k Integer) -> {
      g = (h (Integer) -> (Integer), n Integer) -> {
        r Integer = h(n)
        return r + 1
      }
      return g((x Integer) -> x + k, 10)
    }
  `;

  it('called in its value and in a bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lambdaArg: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 104, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { ownArg: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { captured: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 16, ty: 'Integer', to: 'c' } },
    );
  });
});
