import { expectBehavior } from '../helpers.js';

// A lambda bound in a class block's function is called there, as in any function: its address is
// under the block's, and the block answers it. A block of its own and one extending another.
describe("a lambda in a class block's function", () => {
  const script = `
    @T = () -> *{} ^ {
      h = () -> 1
      @inLambda = {
        f = () -> { x Integer = 3; return x }
        y Integer = f()
        return y
      }
    }
    @U = @T ^ {
      @inLambda = {
        f = () -> { x Integer = 4; return x }
        y Integer = f()
        return y
      }
    }
    @base = { x Integer = @T.inLambda(); return x }
    @extended = { x Integer = @U.inLambda(); return x }
  `;

  it('replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'base', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'extended', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } });
  });
});
