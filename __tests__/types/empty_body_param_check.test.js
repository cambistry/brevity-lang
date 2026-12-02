import { expectBehavior } from '../helpers.js';

// A public handler's typed params are checked on arrival, an empty body's too: the
// sender's tags are only claims.

describe('a typed param of a public handler with an empty body', () => {
  const script = `
    @f = (x Text) -> { }
    @g = (n Integer, s Text) -> { }
  `;

  it('takes a value of its type, replying as an empty body does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a'], 'f'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [], to: 'c' } },
    );
  });

  it('fails on a value of another type whose tag lies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'f'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', ex: { f: 'as Text: got Integer' }, to: 'c' } },
    );
  });

  it('checks each of several', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1, 2], 'g'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '1', ex: { g: 'as Text: got Integer' }, to: 'c' } },
    );
  });
});
