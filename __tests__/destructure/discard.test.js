import { expectBehavior } from '../helpers.js';

describe('underscore discard — positional destructure', () => {
  const script = `
    @discardFirst = (p Integer, q Integer) -->
      ...args = p, q
      _, b = args
      return result: b
    end @discardFirst

    @discardMiddle = (p Integer, q Integer, r Integer) -->
      ...args = p, q, r
      a, _, b = args
      return sum: a + b
    end @discardMiddle

    @discardAll = (p Integer, q Integer) -->
      ...args = p, q
      _, _ = args
      return result: 0
    end @discardAll

    @parenDiscard = (p Integer, q Integer, r Integer) -->
      ...args = p, q, r
      (a, _, b) = args
      return sum: a + b
    end @parenDiscard

    @twoConsecutive = (p Integer, q Integer, r Integer, t Integer) -->
      ...args = p, q, r, t
      a, _, _, d = args
      return sum: a + d
    end @twoConsecutive
  `;


  it('_, b = args — discard first, bind second', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { discardFirst: [99, 42] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('a, _, b = args — discard middle, bind first and third', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { discardMiddle: [10, 99, 20] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': { sum: 'Integer' }, re: { sum: 30 }, to: 'c' } },
    );
  });

  it('_, _ = args — multiple discards, no bindings', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { discardAll: [1, 2] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } },
    );
  });

  it('(a, _, b) = args — paren form with discard', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { parenDiscard: [5, 77, 6] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '4', 'ty': { sum: 'Integer' }, re: { sum: 11 }, to: 'c' } },
    );
  });

  it('a, _, _, d = args — two consecutive discards', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { twoConsecutive: [1, 0, 0, 4] }, 'ty': ['Integer', 'Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '5', 'ty': { sum: 'Integer' }, re: { sum: 5 }, to: 'c' } },
    );
  });
});
