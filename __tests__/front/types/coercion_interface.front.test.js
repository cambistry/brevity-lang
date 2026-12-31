import { compileTree, functionIn, printBinds } from '../helpers.js';

// A coercion's interface is read as a service document is, wherever the coercion stands: in a body,
// at file level and in a class (notes/a-send-needs-a-shape-2026-12-29.md).
describe("a coercion's interface, at file level, in a class and in a body", () => {
  const tree = compileTree(`
    pass = (x Anything) -> x
    @Box = (n Integer) -> *{ @get = () -> { return n } }
    fl = pass(@Box(11)) as { get () -> (Integer) }
    @fileLevel = {
      v = fl.get()
      return v
    }
    @body = {
      x = pass(@Box(11)) as { get () -> (Integer) }
      v = x.get()
      return v
    }
    W = (inner *) -> *{
      d = inner as { get () -> (Integer) }
      @q = {
        v = d.get()
        return v
      }
    }
  `);

  it('types a call through it by its entry', () => {
    expect(printBinds(functionIn(tree, '@fileLevel').body, ['v'])).toEqual(['v Integer']);
    expect(printBinds(functionIn(tree, '@body').body, ['v'])).toEqual(['v Integer']);
    expect(printBinds(functionIn(tree, '@q', 'W').body, ['v'])).toEqual(['v Integer']);
  });
});

describe("a coercion's interface — compile errors", () => {
  it('a slot whose name is no type, at file level', () => {
    expect(() => compileTree(`
      pass = (x Anything) -> x
      @Box = (n Integer) -> *{ @get = () -> { return n } }
      fl = pass(@Box(11)) as { get () -> (count) }
      @go = { return fl.get() }
    `)).toThrow("'count' is not a type");
  });

  it('a slot whose name is no type, in a class', () => {
    expect(() => compileTree(`
      W = (inner *) -> *{
        d = inner as { get (n) -> (Integer) }
        @q = { return d.get(1) }
      }
    `)).toThrow("'n' is not a type");
  });

  it('an entry written with an @', () => {
    expect(() => compileTree(`
      W = (inner *) -> *{
        d = inner as { @get () -> (Integer) }
        @q = { return d.get() }
      }
    `)).toThrow();
  });
});
