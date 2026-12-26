import { expectBehavior } from '../helpers.js';

// Arithmetic on operands no type says are numbers is on numbers, checked when it
// runs: two Texts under `+` join, and any other operand fails. No operand reads as
// 0, and a Float isn't truncated. A null is no \`Anything\`: refused as it arrives.
describe('arithmetic on Anything operands', () => {
  const script = `
    @add = (a Anything, b Anything) -> {
      r Integer = (a + b) as Integer
      return r
    }
    @addF = (a Anything, b Anything) -> {
      r Float = (a + b) as Float
      return r
    }
    @join = (a Anything, b Anything) -> {
      r Text = (a + b) as Text
      return r
    }
  `;

  it('of numbers', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { add: [2, 3] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { addF: [1.5, 2] }, ty: ['Float', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 3.5, ty: 'Float', to: 'c' } },
    );
  });

  it('of two Texts joins them', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { join: ['a', 'b'] }, ty: ['Text', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 'ab', ty: 'Text', to: 'c' } },
    );
  });

  it('with a Text or a Boolean operand fails, and a null one is refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { add: ['t', 1] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', ex: { add: 'error' }, to: 'c' } },
      { input: { id: '2', op: { add: [true, 1] }, ty: ['Boolean', 'Integer'], fr: 'c' } },
      { output: { id: '2', ex: { add: 'error' }, to: 'c' } },
      { input: { id: '3', op: { add: [null, 1] }, ty: ['null', 'Integer'], fr: 'c' } },
      { output: { id: '3', ex: { add: 'unhandled' }, to: 'c' } },
    );
  });
});
