import { compileSource, expectBehavior } from '../helpers.js';

// A typed item of a destructure is a bind of its value, judged as the same bind on a line of its
// own is, and named as written.
describe('a typed item whose value its type can\'t hold — compile errors', () => {
  it('from a tuple written out', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        x Integer, y = "s", 1
        return x: x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Text. Annotate 'x Text', or coerce it with 'as Integer'");
  });

  it('at the actor\'s level', () => {
    expect(() => compileSource(`
      x Integer, y = "s", 1
      @go = { x }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Text. Annotate 'x Text', or coerce it with 'as Integer'");
  });

  it('from a call\'s reply', () => {
    expect(() => compileSource(`
      f = () -> { return "s", 1 }
      @go = (k Integer) -> {
        x Integer, y = f()
        return x: x
      }
    `)).toThrow("Cannot bind 'x Integer' to 'f()' — it can return Text there. Annotate 'x Text', or coerce: 'x Integer = f() as Integer'");
  });

  it('a cell item, named as written', () => {
    expect(() => compileSource(`
      a *Integer, b = "s", 1
      @go = { a }
    `)).toThrow("Cannot bind 'a *Integer' to a value that is Text. Annotate 'a *Text', or coerce it with 'as Integer'");
  });

  it('a cell item in a body, named as written', () => {
    expect(() => compileSource(`
      @go = {
        a *Integer, b = "s", 1
        return a
      }
    `)).toThrow("Cannot bind 'a *Integer' to a value that is Text. Annotate 'a *Text', or coerce it with 'as Integer'");
  });
});

describe('typed items whose values fit', () => {
  const script = `
    f = () -> { return 2, "t" }
    a *Integer, b = 5, "u"
    @go = {
      x Integer, y = f()
      p Decimal, q Text = 3, "v"
      return (x, y, p, q, a, b)
    }
  `;

  it('a literal takes the form its item asks for, as a bind\'s does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', from: 'c' } },
      { output: { id: '1', re: [2, 't', 3, 'v', 5, 'u'], ty: ['Integer', 'Text', 'Decimal', 'Text', 'Integer', 'Text'], to: 'c' } },
    );
  });
});
