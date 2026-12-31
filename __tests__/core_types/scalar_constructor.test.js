import { expectBehavior } from '../helpers.js';

// A builtin scalar type's name, called, is a value constructor: a value of its own type is itself,
// a Text of any scalar is the Text its interpolation gives, a Decimal or a Float of an Integer is
// Math's conversion. At file level and in a body alike.
describe('a scalar constructor', () => {
  const script = `
    n = 2
    c = "n " + Text(n)
    @file = { return c }
    @body = (x Integer, t Text, k Boolean) -> {
      d = 2.5
      f Float = 1.5
      return Text(x), Text(d), Text(f), Text(t), Text(k), Integer(x) + 4, Text(x) == "#{x}", Decimal(x) + 0.5, Float(x) + f
    }
  `;

  it('converts what always converts', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'file', fr: 'c' } },
      { output: { id: '1', re: 'n 2', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { body: [3, 's', true] }, ty: ['Integer', 'Text', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: ['3', '2.5', '1.5e+0', 's', 'true', 7, true, 3.5, 4.5], ty: ['Text', 'Text', 'Text', 'Text', 'Text', 'Integer', 'Boolean', 'Decimal', 'Float'], to: 'c' } },
    );
  });
});
