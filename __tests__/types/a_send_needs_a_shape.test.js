import { expectBehavior, compileSource } from '../helpers.js';

// A send needs a shape to send to (notes/a-send-needs-a-shape-2026-12-29.md): a value typed `Actor`
// or `Anything` gives no ops, so it's coerced to one, a class or an interface, and its reply is
// the shape's type.
describe('a send to a value coerced to a shape', () => {
  const script = `
    @Box = (n Integer) -> *{
      @who = () -> { return "box" }
      @get = () -> { return n }
      @count *Integer = 3
    }
    s = actor {
      @get = { return 5 }
    }
    pass = (x Anything) -> x

    @toClass = {
      a Actor = @Box(1)
      return (a as @Box).who()
    }
    @bound = {
      a Actor = @Box(2)
      b = a as @Box
      return b.get()
    }
    @typed = {
      a Actor = @Box(3)
      b @Box = a
      return b.get()
    }
    @build = {
      k Actor = pass(@Box)
      m = (k as @Box)(7)
      return m.get()
    }
    @singleton = {
      y = pass(s)
      x = y as { get () -> (Integer) }
      return x.get() + 1
    }
    @unboxed = {
      a = @Box(4)
      t Actor = a
      b @Box = t
      return b.get()
    }
    @toInterface = {
      y = pass(@Box(5))
      x = y as { get () -> (Integer) }
      return x.get() + 1
    }
    @readClass = {
      a Actor = @Box(1)
      return (a as @Box).count
    }
    rd = (a Actor) -> { return (a as @Box).count + 1 }
    @viaParam = { return rd(@Box(2)) }
    @heldTyped = {
      x = pass(@Box(5)) as { count () -> (Integer) }
      c Integer = x.count
      return c + 1
    }
    K = () -> *{
      @k = {
        x = pass(@Box(5)) as { count () -> (Integer) }
        c Integer = x.count
        return c + 1
      }
    }
    @inClass = { return K().k() }
    @readShape = {
      y = pass(@Box(1))
      x = y as { count () -> (Integer) }
      return x.count + 1
    }
    @inCell = {
      k *Actor = s
      x = k as { get () -> (Integer) }
      return x.get()
    }
  `;

  it('to a class, in place', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toClass', fr: 'c' } },
      { output: { id: '1', re: 'box', ty: 'Text', to: 'c' } },
    );
  });

  // An actor answers \`as\` its own class with itself; bound to \`Actor\`, it's bound as it is.
  it('to a class, bound: the instance itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bound', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'typed', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'unboxed', fr: 'c' } },
      { output: { id: '3', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'build', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'singleton', fr: 'c' } },
      { output: { id: '5', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a read, to a class in place and to an interface, by a param, held typed, in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'readClass', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'readShape', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'viaParam', fr: 'c' } },
      { output: { id: '3', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'heldTyped', fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'inClass', fr: 'c' } },
      { output: { id: '5', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('to an interface, of an instance held as anything and a singleton in a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toInterface', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inCell', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});

// A read is its op's call wherever it stands: an operand, in interpolated text. Here the class is
// the only one passed, so the coerced value is known as an instance of it.
describe('a coerced read of the one class passed, as an operand and interpolated', () => {
  const script = `
    @Box = (n Integer) -> *{
      @count *Integer = 3
    }
    pass = (x Anything) -> x
    @operand = {
      x = pass(@Box(5)) as { count () -> (Integer) }
      return x.count * 10
    }
    @interp = {
      x = pass(@Box(5)) as { count () -> (Integer) }
      return "n=#{x.count}"
    }
  `;

  it('its reply\'s one value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'operand', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'interp', fr: 'c' } },
      { output: { id: '2', re: 'n=3', ty: 'Text', to: 'c' } },
    );
  });
});

describe('a send with no shape — compile errors', () => {
  it('a call on an Actor', () => {
    expect(() => compileSource(`
      @Box = () -> *{ @who = () -> { return "box" } }
      @go = (a Actor) -> { return a.who() }
    `)).toThrow("Cannot call 'who': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a call on Anything', () => {
    expect(() => compileSource(`
      @go = (a Anything) -> { return a.who() }
    `)).toThrow("Cannot call 'who': 'a' is Anything, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a construction of an Actor', () => {
    expect(() => compileSource(`
      @go = (k Actor) -> {
        m = k(8)
        return 1
      }
    `)).toThrow("Cannot build with it: 'k' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  it('a function the shape it is coerced to lacks', () => {
    expect(() => compileSource(`
      @go = (y Anything) -> {
        x = y as { get () -> (Integer) }
        return x.nope()
      }
    `)).toThrow("'x' has no function 'nope' in the shape it's coerced to. Available: get");
  });
});
