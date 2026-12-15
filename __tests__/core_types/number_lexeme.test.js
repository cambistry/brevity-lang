import { expectBehavior } from '../helpers.js';

// A number's lexeme is its kind (notes/opre-untagged-scalars-2026-12-09.md): an Integer's has no
// fraction or exponent, a Decimal's a fraction, a Float's an exponent. Each reply here is read by
// its lexeme against its tag, and each input is written by its tag.
describe('a number replied and received by its lexeme', () => {
  const script = `
    id = (x Anything) -> x
    @floats = { return a: 4e0, b: 1.5e0 }
    @decimals = { return a: 1.10, b: 2.00 }
    @big = { return n: 18446744073709551617 }
    @anyFloats = { return a: id(4e0), b: id(1.5e0) }
    @anyDecimals = { return a: id(1.10), b: id(2.00) }
    @anyBig = { return n: id(18446744073709551617) }
    @float = (x Float) -> x
    @decimal = (x Decimal) -> x
    @integer = (x Integer) -> x
    @anything = (x Anything) -> x
  `;

  it('a Float replied, whole and not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'floats', fr: 'c' } },
      { output: { id: '1', re: { a: 4, b: 1.5 }, ty: { a: 'Float', b: 'Float' }, to: 'c' } },
    );
  });
  it('a Decimal replied, its trailing zeros', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'decimals', fr: 'c' } },
      { output: { id: '1', re: { a: 1.1, b: 2 }, ty: { a: 'Decimal', b: 'Decimal' }, to: 'c' } },
    );
  });
  it('an Integer past 2^64 replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'big', fr: 'c' } },
      { output: { id: '1', re: { n: 18446744073709551617n }, ty: { n: 'Integer' }, to: 'c' } },
    );
  });
  it('a Float replied through Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'anyFloats', fr: 'c' } },
      { output: { id: '1', re: { a: 4, b: 1.5 }, ty: { a: 'Float', b: 'Float' }, to: 'c' } },
    );
  });
  it('a Decimal replied through Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'anyDecimals', fr: 'c' } },
      { output: { id: '1', re: { a: 1.1, b: 2 }, ty: { a: 'Decimal', b: 'Decimal' }, to: 'c' } },
    );
  });
  it('an Integer past 2^64 replied through Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'anyBig', fr: 'c' } },
      { output: { id: '1', re: { n: 18446744073709551617n }, ty: { n: 'Integer' }, to: 'c' } },
    );
  });
  it('a whole Float received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'float'], ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
    );
  });
  it('a whole Decimal received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'decimal'], ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Decimal', to: 'c' } },
    );
  });
  it('an Integer past 2^64 received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[18446744073709551617n], 'integer'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 18446744073709551617n, ty: 'Integer', to: 'c' } },
    );
  });
  it('a whole Float received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'anything'], ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
    );
  });
  it('a fractional Float received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1.5], 'anything'], ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 1.5, ty: 'Float', to: 'c' } },
    );
  });
  it('a whole Decimal received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'anything'], ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Decimal', to: 'c' } },
    );
  });
  it('an Integer past 2^64 received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[18446744073709551617n], 'anything'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 18446744073709551617n, ty: 'Integer', to: 'c' } },
    );
  });
});
