import { compileTree } from '../helpers.js';

// A typed item of a destructure is a bind of its value, judged as the same bind on a line of its
// own is, and named as written.
describe('a typed item whose value its type can\'t hold — compile errors', () => {
  it('from a tuple written out', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> {
        x Integer, y = "s", 1
        return x: x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Text. Annotate 'x Text', or coerce it with 'as Integer'");
  });

  it('at the actor\'s level', () => {
    expect(() => compileTree(`
      x Integer, y = "s", 1
      @go = { x }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Text. Annotate 'x Text', or coerce it with 'as Integer'");
  });

  it('from a call\'s reply', () => {
    expect(() => compileTree(`
      f = () -> { return "s", 1 }
      @go = (k Integer) -> {
        x Integer, y = f()
        return x: x
      }
    `)).toThrow("Cannot bind 'x Integer' to 'f()' — it can return Text there. Annotate 'x Text', or coerce: 'x Integer = f() as Integer'");
  });

  it('a cell item, named as written', () => {
    expect(() => compileTree(`
      a *Integer, b = "s", 1
      @go = { a }
    `)).toThrow("Cannot bind 'a *Integer' to a value that is Text. Annotate 'a *Text', or coerce it with 'as Integer'");
  });
});
