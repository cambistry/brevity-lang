import { compileTree, functionIn, printBinds, printContract } from '../helpers.js';

// A send needs a shape to send to (notes/a-send-needs-a-shape-2026-12-29.md): a value typed `Actor`
// or `Anything` gives no ops. Coerced to one, a class or an interface, its reply is the shape's type;
// so is a construction through a value coerced to a class.
describe('a send to a value coerced to a shape, its reply typed by the shape', () => {
  const tree = compileTree(`
    @Box = (n Integer) -> *{
      @who = () -> { return "box" }
      @get = () -> { return n }
      @count *Integer = 1
    }
    pass = (x Anything) -> x
    @readClass = (a Actor) -> {
      v = (a as @Box).count
      return v
    }
    @readShape = (y Anything) -> {
      x = y as { count () -> (Integer) }
      v = x.count
      return v
    }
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

  it('a read and a silent call, to a class in place and to an interface', () => {
    expect(printBinds(functionIn(tree, '@readClass').body, ['v'])).toEqual(['v Integer']);
    expect(printBinds(functionIn(tree, '@readShape').body, ['v'])).toEqual(['v Integer']);
  });

  // A read the coercion makes a send is its op's call, as every target sends one.
  it("a read, so made a send: its op's call", () => {
    const reads = (fn) => {
      const out = [];
      const walk = (n, seen = new Set()) => {
        if (!n || typeof n !== 'object' || seen.has(n)) return;
        seen.add(n);
        if (n.method === 'count' || n.property === 'count') out.push(`${n.type} ${printContract(n)}`);
        for (const v of Object.values(n)) walk(v, seen);
      };
      walk(functionIn(tree, fn));
      return out;
    };
    expect([...reads('@readClass'), ...reads('@readShape')]).toEqual([
      'DotCallExpr .count() to value a op count, read as "Integer"',
      'DotCallExpr .count() to value x op count, read as "Integer"',
    ]);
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
  // A published value's read and a silent call are sends too.
  it('a read on an Actor, and a silent call on an Actor or Anything', () => {
    expect(() => compileTree(`
      @Box = () -> *{ @count *Integer = 1 }
      @read = (a Actor) -> { return a.count }
    `)).toThrow("Cannot read 'count': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
    expect(() => compileTree(`
      @silent. = (a Anything) -> { a.ping. }
    `)).toThrow("Cannot call 'ping.': 'a' is Anything, which gives no ops to send. Coerce it to a shape with 'as'");
    expect(() => compileTree(`
      @Box = () -> *{ @ping. = () -> { } }
      @silent. = (a Actor) -> { a.ping. }
    `)).toThrow("Cannot call 'ping.': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  // A \`*\` param's shape is what its uses send it, checked where it's given, whatever gives it.
  it('a * param given an actor whose class lacks what its uses send, or of no class known here', () => {
    expect(() => compileTree(`
      Box = () -> *{ @who = { return "b" } }
      R = (inner *) -> *{ @p = { return inner.zap() } }
      @go = {
        r = R(Box())
        return r.p()
      }
    `)).toThrow("'R' requires '@zap' on ref param 'inner', but 'Box' does not have it");
    expect(() => compileTree(`
      R = (inner *) -> *{ @p = { return inner.zap() } }
      @go = (a Actor) -> {
        r = R(a)
        return r.p()
      }
    `)).toThrow("Cannot call 'zap' on 'a', given to 'R' as 'inner': it is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
  });

  // Wherever the construction stands: sent to at once (\`R(Box()).p()\`), given as an arg.
  it('a * param given so in a construction sent to at once, or an arg', () => {
    expect(() => compileTree(`
      Box = () -> *{ @who = { return "b" } }
      R = (inner *) -> *{ @p = { return inner.zap() } }
      @go = { return R(Box()).p() }
    `)).toThrow("'R' requires '@zap' on ref param 'inner', but 'Box' does not have it");
    expect(() => compileTree(`
      R = (inner *) -> *{ @p = { return inner.zap() } }
      @go = (a Actor) -> { return R(a).p() }
    `)).toThrow("Cannot call 'zap' on 'a', given to 'R' as 'inner': it is Actor, which gives no ops to send. Coerce it to a shape with 'as'");
    expect(() => compileTree(`
      Box = () -> *{ @who = { return "b" } }
      R = (inner *) -> *{ @p = { return inner.zap() } }
      keep = (x Anything) -> 1
      @go = { return keep(R(Box())) }
    `)).toThrow("'R' requires '@zap' on ref param 'inner', but 'Box' does not have it");
  });

  // A read of the param's published value is sent it too.
  it("a * param read: its class has the value", () => {
    expect(() => compileTree(`
      Box = () -> *{ @who = { return "b" } }
      Q = (inner *) -> *{ @q = { return inner.k } }
      @go = {
        r = Q(Box())
        return r.q()
      }
    `)).toThrow("'Q' requires '@k' on ref param 'inner', but 'Box' does not have it");
  });
});
