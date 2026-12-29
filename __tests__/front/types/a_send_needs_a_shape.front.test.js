import { compileTree, functionIn, printBinds } from '../helpers.js';

// A send needs a shape to send to (notes/a-send-needs-a-shape-2026-12-29.md): a value typed `Actor`
// or `Anything` gives no ops. Coerced to one, a class or an interface, its reply is the shape's type;
// so is a construction through a value coerced to a class.
describe('a send to a value coerced to a shape, its reply typed by the shape', () => {
  const tree = compileTree(`
    @Box = (n Integer) -> *{
      @who = () -> { return "box" }
      @get = () -> { return n }
    }
    pass = (x Anything) -> x
    @toClass = (a Actor) -> {
      w = (a as @Box).who()
      return w
    }
    @build = (k Actor) -> {
      m = (k as @Box)(7)
      v = m.get()
      return v
    }
    @toInterface = (y Anything) -> {
      x = y as { get () -> (Integer) }
      v = x.get()
      return v
    }
    W = (inner *) -> *{
      d = inner as { @half (n: Integer) -> (result: Integer) }
      @q = (n Integer) -> {
        :result = d.half(:n)
        return :result
      }
    }
  `);

  it('to a class, in place', () => {
    expect(printBinds(functionIn(tree, '@toClass').body, ['w'])).toEqual(['w Text']);
  });

  it('a construction through a value coerced to a class: an actor, sent to by the class', () => {
    expect(printBinds(functionIn(tree, '@build').body, ['m', 'v'])).toEqual(['m Actor', 'v Integer']);
  });

  it('to an interface, in a body and in a class', () => {
    expect(printBinds(functionIn(tree, '@toInterface').body, ['v'])).toEqual(['v Integer']);
    expect(printBinds(functionIn(tree, '@q', 'W').body, ['result'])).toEqual(['result Integer']);
  });
});

describe('a send with no shape — compile errors', () => {
  it('a call on an Actor, a param or a bind', () => {
    expect(() => compileTree(`
      @Box = () -> *{ @who = () -> { return "box" } }
      @go = (a Actor) -> { return a.who() }
    `)).toThrow("Cannot call 'who': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
    expect(() => compileTree(`
      @Box = () -> *{ @who = () -> { return "box" } }
      @go = {
        a Actor = @Box()
        return a.who()
      }
    `)).toThrow("Cannot call 'who': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a call on Anything, an element of a List of it too', () => {
    expect(() => compileTree(`
      @go = (a Anything) -> { return a.who() }
    `)).toThrow("Cannot call 'who': 'a' is Anything, which gives no ops to send. Coerce it to a shape with 'as'");
    expect(() => compileTree(`
      C = () -> *{ @n = { 1 } }
      @go = {
        cs List = [C()]
        ns List = over(cs) (c) -> { c.n() }
        return ns
      }
    `)).toThrow("Cannot call 'n': 'c' is Anything, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a construction of an Actor', () => {
    expect(() => compileTree(`
      @go = (k Actor) -> {
        m = k(8)
        return 1
      }
    `)).toThrow("Cannot build with it: 'k' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a function the shape it is coerced to lacks', () => {
    expect(() => compileTree(`
      @go = (y Anything) -> {
        x = y as { get () -> (Integer) }
        return x.nope()
      }
    `)).toThrow("'x' has no function 'nope' in the shape it's coerced to. Available: get");
  });
});
