import { compileTree, functionIn } from '../helpers.js';

// A scalar constructor takes what always converts (notes/scalar-constructors-2026-12-30.md): its own
// type's value; a Text of any scalar; a Decimal or a Float of an Integer. It lowers to what it is.
describe('a scalar constructor', () => {
  const tree = compileTree(`
    @own = (x Integer) -> Integer(x)
    @text = (d Decimal) -> Text(d)
    @wider = (x Integer) -> Decimal(x)
  `);
  const value = (name) => functionIn(tree, name).body.at(-1).fields[0].expr;

  it("is its own type's value itself, a Text the interpolation's, a wider number Math's conversion", () => {
    expect(value('@own')).toEqual(expect.objectContaining({ type: 'Identifier', name: 'x' }));
    expect(value('@text')).toEqual(expect.objectContaining({ type: 'InterpolatedString' }));
    expect(value('@text').ty).toBe('Text');
    expect(value('@wider')).toEqual(expect.objectContaining({ type: 'MathMethodExpr', method: 'to_decimal' }));
    expect(value('@wider').ty).toBe('Decimal');
  });
});

// What may not convert, or may lose something, is a compile error naming what converts it.
describe('a scalar constructor of what may not convert — compile errors', () => {
  it('a number of another, narrower or of a Text', () => {
    expect(() => compileTree('@b = { return Integer("abc") }'))
      .toThrow("'Integer(…)' makes an Integer of an Integer only: Text may not convert, or may lose something (line 1). Convert it with 'Math.to_integer(…)'");
    expect(() => compileTree('@b = (d Decimal) -> Integer(d)'))
      .toThrow("'Integer(…)' makes an Integer of an Integer only: Decimal may not convert, or may lose something (line 1). Convert it with 'Math.to_integer(…)'");
    expect(() => compileTree('@b = (d Decimal) -> Float(d)'))
      .toThrow("'Float(…)' makes a Float of a Float or an Integer: Decimal may not convert, or may lose something (line 1). Convert it with 'Math.to_float(…)'");
  });

  it('a Boolean of anything but a Boolean', () => {
    expect(() => compileTree('@b = { return Boolean(1) }'))
      .toThrow("'Boolean(…)' makes a Boolean of a Boolean only: Integer may not convert, or may lose something (line 1)");
  });

  it('a Text of what is no scalar', () => {
    expect(() => compileTree('@b = { return Text([1]) }'))
      .toThrow("'Text(…)' makes a Text of a scalar, and List[Integer] is none (line 1)");
  });

  it('of other than one value', () => {
    expect(() => compileTree('@b = { return Text() }')).toThrow("'Text(…)' makes a Text of one value (line 1)");
  });
});
