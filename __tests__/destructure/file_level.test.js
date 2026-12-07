import { expectBehavior } from '../helpers.js';

// A destructure at the top of a file binds each name as a cell, as `a = f()` does: the
// value taken apart once, as the file's actor is made, and each name read by its functions.

const script = `
  f = (k Integer) -> { return k, n: k + 1 }
  a Integer, n: Integer = f(1)
  [x Integer, y Integer] = [10, 20]
  key: v Integer = (key: 5)
  @get = { a + n + x + y + v }
  @setA. = (z Integer) -> { a <- z }
  @getA = { a }
`;

describe('a destructure at file level', () => {
  it('binds each name as a cell, read by the file\'s functions', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', re: [38], ty: ['Integer'], to: 'c' } },
    );
  });

  it('each is a cell of its own: a write to one is read back, the others as they were', async () => {
    await expectBehavior(script,
      { input: { op: [[7], 'setA.'], ty: [['Integer']], from: 'c' } },
      { input: { id: '1', op: 'getA', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'get', from: 'c' } },
      { output: { id: '2', re: [44], ty: ['Integer'], to: 'c' } },
    );
  });
});
