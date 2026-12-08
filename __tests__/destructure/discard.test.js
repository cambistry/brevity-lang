import { expectBehavior } from '../helpers.js';

describe('underscore discard — positional destructure', () => {
  const script = `
    @discardFirst = (
      ...args
    ) -->
      _, b = args
      return result: b as Integer
    end @discardFirst

    @discardMiddle = (
      ...args
    ) -->
      a, _, b = args
      return sum: (a + b) as Integer
    end @discardMiddle

    @discardAll = (
      ...args
    ) -->
      _, _ = args
      return result: 0
    end @discardAll

    @parenDiscard = (
      ...args
    ) -->
      (a, _, b) = args
      return sum: (a + b) as Integer
    end @parenDiscard

    @twoConsecutive = (
      ...args
    ) -->
      a, _, _, d = args
      return sum: (a + d) as Integer
    end @twoConsecutive
  `;

  it('_, b = args — discard first, bind second', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[99, 42], 'discardFirst'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('a, _, b = args — discard middle, bind first and third', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[10, 99, 20], 'discardMiddle'], 'ty': [['Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '2', 'ty': [{ sum: 'Integer' }], re: [{ sum: 30 }], to: 'c' } },
    );
  });

  it('_, _ = args — multiple discards, no bindings', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[1, 2], 'discardAll'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } },
    );
  });

  it('(a, _, b) = args — paren form with discard', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[5, 77, 6], 'parenDiscard'], 'ty': [['Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '4', 'ty': [{ sum: 'Integer' }], re: [{ sum: 11 }], to: 'c' } },
    );
  });

  it('a, _, _, d = args — two consecutive discards', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[1, 0, 0, 4], 'twoConsecutive'], 'ty': [['Integer', 'Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '5', 'ty': [{ sum: 'Integer' }], re: [{ sum: 5 }], to: 'c' } },
    );
  });
});
