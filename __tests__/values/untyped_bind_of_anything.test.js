import { expectBehavior } from '../helpers.js';

// A name bound with no type to a value of Anything is an Anything, as one written so: replied, it's
// tagged by what it holds.
describe('a name bound to a value of Anything, replied', () => {
  const script = `
    plain = Text.split("a b", " ")
    @typed = (i Integer) -> {
      r Anything = if (i >= 0) List.at(plain, i) ?? "?" else "?"
      return :r
    }
    @untyped = (i Integer) -> {
      r = if (i >= 0) List.at(plain, i) ?? "?" else "?"
      return :r
    }
  `;

  it('is tagged by what it holds, typed or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { typed: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { r: 'a' }, ty: { r: 'Text' }, to: 'c' } },
      { input: { id: '2', op: { untyped: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { r: 'a' }, ty: { r: 'Text' }, to: 'c' } });
  });
});
