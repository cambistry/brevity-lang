import { expectBehavior } from '../helpers.js';

// A comparison of a value of `Integer | Float` takes the number it holds, as it runs: a Float is
// compared as one, never cut to an Integer.
describe('comparing a union of numbers', () => {
  const script = `
    @lt = (a Integer | Float) -> a < 3
    @ge = (a Integer | Float) -> 3 >= a
    @gt = (a Integer | Float) -> a > 3
    @eq = (a Integer | Float) -> a == 2
  `;

  it('is true of a Float less than an Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lt: 2.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } });
  });

  it('is false of an Integer not less than it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lt: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } });
  });

  it('is false of an Integer below a Float above it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ge: 3.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } });
  });

  it('is true of a Float just above an Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { gt: 3.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } });
  });

  it('is true of a Float equal to an Integer, as one of Float is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { eq: 2.0 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } });
  });
});
