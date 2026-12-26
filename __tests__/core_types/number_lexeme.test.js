import { expectBehavior } from '../helpers.js';

// A number's lexeme is its kind (notes/wire-untagged-scalars-2026-12-09.md): an Integer's has no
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
    @mixed = {
      xs List[Integer | Float] = [1, 4e0]
      return xs
    }
    @mixedIn = (xs List[Integer | Float]) -> "#{List.first(xs)} #{List.last(xs)}"
    @decimalsAndFloats = () : List[Decimal | Float] -> [1.5, 2.5e0]
    @declaredDecimalsAndFloats = {
      xs List[Decimal | Float] = [1.5, 2.5e0]
      return xs
    }
    @decimalArg = (d Decimal) : List[Decimal | Float] -> [d, 2.5e0]
    @decimalOrFloat = (x Decimal | Float) -> [x]
    @negativeZero = {
      z Float = 0.0e0 * -1.0e0
      return z
    }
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
      { input: { id: '1', op: { float: 4 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
    );
  });
  it('a fractional Float received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { float: 1.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 1.5, ty: 'Float', to: 'c' } },
    );
  });
  it('a fractional Decimal received, declared and as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { decimal: 1.1 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 1.1, ty: 'Decimal', to: 'c' } },
      { input: { id: '2', op: { anything: 1.1 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '2', re: 1.1, ty: 'Decimal', to: 'c' } },
    );
  });
  // A whole Float in a union slot is a Float, though it looks an Integer: tagged so, and taken so
  // (its Text, `4.0e+0`, a Float's).
  it('a whole Float in a union slot, replied and received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', fr: 'c' } },
      { output: { id: '1', re: [1, 4], ty: ['%t', 'List', ['Integer', 'Float']], to: 'c' } },
      { input: { id: '2', op: { mixedIn: [1n, 4] }, ty: ['%t', 'List', ['Integer', 'Float']], fr: 'c' } },
      { output: { id: '2', re: '1 4.0e+0', ty: 'Text', to: 'c' } },
    );
  });
  // A Decimal in a slot that allows a Float stays a Decimal: a literal, a declared List's, an arg's,
  // and one taken through a union param.
  it('a Decimal in a union slot, replied and received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'decimalsAndFloats', fr: 'c' } },
      { output: { id: '1', re: [1.5, 2.5], ty: ['%t', 'List', ['Decimal', 'Float']], to: 'c' } },
      { input: { id: '2', op: 'declaredDecimalsAndFloats', fr: 'c' } },
      { output: { id: '2', re: [1.5, 2.5], ty: ['%t', 'List', ['Decimal', 'Float']], to: 'c' } },
      { input: { id: '3', op: { decimalArg: 1.5 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '3', re: [1.5, 2.5], ty: ['%t', 'List', ['Decimal', 'Float']], to: 'c' } },
      { input: { id: '4', op: { decimalOrFloat: 1.5 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '4', re: 1.5, ty: ['%t', 'List', 'Decimal'], to: 'c' } },
      { input: { id: '5', op: { decimalOrFloat: 1.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '5', re: 1.5, ty: ['%t', 'List', 'Float'], to: 'c' } },
    );
  });
  it('a negative zero Float keeps its sign', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'negativeZero', fr: 'c' } },
      { output: { id: '1', re: -0, ty: 'Float', to: 'c' } },
      { input: { id: '2', op: { float: -0 }, ty: 'Float', fr: 'c' } },
      { output: { id: '2', re: -0, ty: 'Float', to: 'c' } },
    );
  });
  it('a whole Decimal received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { decimal: 2 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Decimal', to: 'c' } },
    );
  });
  it('an Integer past 2^64 received', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { integer: 18446744073709551617n }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 18446744073709551617n, ty: 'Integer', to: 'c' } },
    );
  });
  it('a whole Float received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anything: 4 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
    );
  });
  it('a fractional Float received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anything: 1.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 1.5, ty: 'Float', to: 'c' } },
    );
  });
  it('a whole Decimal received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anything: 2 }, ty: 'Decimal', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Decimal', to: 'c' } },
    );
  });
  it('an Integer past 2^64 received as Anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anything: 18446744073709551617n }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 18446744073709551617n, ty: 'Integer', to: 'c' } },
    );
  });
});
