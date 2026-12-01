import { expectBehavior } from '../helpers.js';

// A member of an actor that holds an actor is called through: `d.c.n()` reads `d`'s `c`, the
// actor it holds, and calls `n` on that.
describe('a call through an actor\'s member', () => {
  const script = `
    C = *{
      @n = () -> 7
      @plus = (k Integer) -> k + 1
    }
    D = *{ @c = C() }
    @member = { d = D(); x Integer = d.c.n(); return x }
    @withArg = { d = D(); x Integer = d.c.plus(4); return x }
  `;

  it('with no args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'member', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('with an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'withArg', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });
});
