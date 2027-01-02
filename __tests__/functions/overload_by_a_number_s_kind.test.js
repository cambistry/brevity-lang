import { expectBehavior } from '../helpers.js';

// A call of an overload its front end can't settle (its arg held as Anything) takes the clause its
// value's kind fits, as it runs: an Integer fits no Decimal param, and a value no clause fits fails.
describe('an overload called with a number held as Anything', () => {
  const script = `
    first = (x Decimal) -> "decimal"
    first << (x Integer) -> "integer"
    only = (x Decimal) -> "decimal"
    only << (x Text) -> "text"
    @pick = (v Anything) -> first(v)
    @none = (v Anything) -> only(v)
  `;

  it('takes the Integer clause for an Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pick: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'integer', ty: 'Text', to: 'c' } });
  });

  it('takes the Decimal clause for a Decimal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pick: 2.5 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 'decimal', ty: 'Text', to: 'c' } });
  });

  it('fails for a value no clause fits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { none: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { none: 'error' }, to: 'c' } });
  });

  it('takes the Text clause for a Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { none: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'text', ty: 'Text', to: 'c' } });
  });
});
