import { expectBehavior } from '../helpers.js';

describe('typed items whose values fit', () => {
  const script = `
    f = () -> { return 2, "t" }
    a *Integer, b = 5, "u"
    @go = {
      x Integer, y = f()
      p Decimal, q Text = 3, "v"
      return (x, y, p, q, a, b)
    }
  `;

  it('a literal takes the form its item asks for, as a bind\'s does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: [2, 't', 3, 'v', 5, 'u'], ty: ['Integer', 'Text', 'Decimal', 'Text', 'Integer', 'Text'], to: 'c' } },
    );
  });
});
