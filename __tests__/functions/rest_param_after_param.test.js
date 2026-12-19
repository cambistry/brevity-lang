import { expectBehavior } from '../helpers.js';

// A handler with a rest param after another param builds, and a branch that doesn't read the
// rest replies as any other. What the rest holds there (the args whole, or those after the
// params before it) is `a-rest-param-after-another-param`'s.
describe('a rest param after another param', () => {
  const script = `
    @guarded = (n Integer, ...xs) -> {
      if n > 0 { return xs }
      return 0
    }
  `;

  it('a branch that reads the param before it alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: [0, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });
});
