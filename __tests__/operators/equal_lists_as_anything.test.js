import { expectBehavior } from '../helpers.js';

// `==` of Lists held as Anything compares them by value, however each is held: sent in, or made here.
describe('== of Lists held as Anything', () => {
  const script = `
    @eq = (a Anything, b Anything) -> a == b
    @mixed = (a Anything) -> {
      b Anything = [1, 2]
      return a == b
    }
  `;

  it('is true of two equal Lists sent in', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { eq: [[1], [1]] }, ty: [['%t', 'List', ['Integer']], ['%t', 'List', ['Integer']]], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } });
  });

  it('is false of two Lists of different lengths', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { eq: [[1], [1, 1]] }, ty: [['%t', 'List', ['Integer']], ['%t', 'List', ['Integer', 'Integer']]], fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } });
  });

  it('is true of a List sent in and an equal one made here', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixed: [1, 2] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } });
  });
});
