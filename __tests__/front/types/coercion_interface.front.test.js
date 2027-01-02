import { compileTree } from '../helpers.js';

// A call through a bind coerced to an interface (`x = v as { … }`) is checked against it wherever
// it stands: each arg is one its param takes (src/typing.js), named or positional, in a body, at
// file level and at class level.
describe("a call through a coerced bind's interface", () => {
  it('is checked in a return', () => {
    expect(() => compileTree(`
      pass = (x Anything) -> x
      @body = {
        x = pass(5) as { get (key: Text) -> (Integer) }
        return x.get(key: 4) + 1
      }
    `)).toThrow("Type mismatch: cast 'x' constrains '@get' param 'key' to 'Text', but got 'Integer'");
  });

  it('is checked inside an expression, a positional arg too', () => {
    expect(() => compileTree(`
      pass = (x Anything) -> x
      @pos = {
        y = pass(5) as { get (Text) -> (Integer) }
        return pass(y.get(4) + 1)
      }
    `)).toThrow("Type mismatch: cast 'y' constrains '@get' param 1 to 'Text', but got 'Integer'");
  });

  it('is checked at file level', () => {
    expect(() => compileTree(`
      pass = (x Anything) -> x
      fl = pass(5) as { get (key: Text) -> (Integer) }
      @file = { return pass(fl.get(key: 4)) }
    `)).toThrow("Type mismatch: cast 'fl' constrains '@get' param 'key' to 'Text', but got 'Integer'");
  });

  it('is checked at class level', () => {
    expect(() => compileTree(`
      K = (inner Anything) -> *{
        d = inner as { get (key: Text) -> (Integer) }
        @k = { return [d.get(key: 4)] }
      }
    `)).toThrow("Type mismatch: cast 'd' constrains '@get' param 'key' to 'Text', but got 'Integer'");
  });

  it('takes an arg its param takes', () => {
    expect(() => compileTree(`
      pass = (x Anything) -> x
      @ok = {
        y = pass(5) as { get (Text) -> (Integer) }
        return y.get("a") + 1
      }
    `)).not.toThrow();
  });
});
