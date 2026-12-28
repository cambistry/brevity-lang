import { compileTree, functionIn } from '../helpers.js';

// A tuple's slot holds one value, never a tuple (notes/tuples-don-t-nest-2026-12-24.md): a tuple
// written, or a name holding one, as a slot's value, positional or named, is refused wherever a
// tuple is structured. A tuple standing alone as the whole of one is that tuple.
describe('a tuple in a slot — compile errors', () => {
  it('a reply\'s positional slot, first or last', () => {
    expect(() => compileTree(`
      @go = { return (a: 3), 1 }
    `)).toThrow("Slot 1 holds a tuple, (a: Integer): a tuple's slot holds one value, never a tuple");
    expect(() => compileTree(`
      @go = { return 1, (a: 3) }
    `)).toThrow("Slot 2 holds a tuple, (a: Integer): a tuple's slot holds one value, never a tuple");
  });

  it('beside a List: the whole reply is the tuple', () => {
    expect(() => compileTree(`
      @go = { return [1, 2], (a: 3) }
    `)).toThrow("Slot 2 holds a tuple, (a: Integer): a tuple's slot holds one value, never a tuple");
  });

  it('a reply\'s named slot', () => {
    expect(() => compileTree(`
      @go = { return v: (a: 1, b: "x") }
    `)).toThrow("Slot 'v' holds a tuple, (a: Integer, b: Text): a tuple's slot holds one value, never a tuple");
  });

  it('a call\'s named arg', () => {
    expect(() => compileTree(`
      f = (x: Anything) -> { return 1 }
      @go = { return f(x: (head: 1, tail: 2)) }
    `)).toThrow("Slot 'x' holds a tuple, (head: Integer, tail: Integer): a tuple's slot holds one value, never a tuple");
  });

  it('a held tuple as one arg among others', () => {
    expect(() => compileTree(`
      f = (a Integer, b Integer, k: Text) -> a + b
      @go = {
        ...w = (1, 2, k: "a")
        return f(w, k: "z")
      }
    `)).toThrow("Slot 1 holds a tuple, (Integer, Integer, k: Text): a tuple's slot holds one value, never a tuple (line 5)");
  });

  it('an op\'s arg', () => {
    expect(() => compileTree(`
      use Sink = "Sink" as { take (Integer, Integer) -> () }
      @go = (k Integer) -> {
        Sink.take(1, (k, b: "x"))
        return 1
      }
    `)).toThrow("Slot 2 holds a tuple, (Integer, b: Text): a tuple's slot holds one value, never a tuple");
  });

  it('a type\'s construction', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = { return Point(x: (1, 2), y: 2) }
    `)).toThrow("Slot 'x' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple");
  });

  it('a name holding a tuple, in a named slot', () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2, k: "a" }
      @go = {
        ...t = two()
        return v: t
      }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, Integer, k: Text): a tuple's slot holds one value, never a tuple (line 5)");
  });

  it('a name holding a tuple or null', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> {
        x = if (k > 0) (k, b: "x") else null
        return v: x
      }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, b: Text) | null: a tuple's slot holds one value, never a tuple (line 4)");
  });

  it('a tuple written in a tuple written out', () => {
    expect(() => compileTree(`
      @go = {
        x Anything = ((a: 1), 2)
        return 1
      }
    `)).toThrow("Slot 1 holds a tuple, (a: Integer): a tuple's slot holds one value, never a tuple");
  });
});

// Only a tuple of one positional slot unpacks to its value: `(x)` is `x`.
// By the value's type, whatever expression gives it, and with the line it's on.
describe('a tuple in a slot, by its type — compile errors', () => {
  it('an `if` whose value is a tuple, positional', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> { return 1, if (k > 0) (a: 3) else (a: 4) }
    `)).toThrow("Slot 2 holds a tuple, (a: Integer): a tuple's slot holds one value, never a tuple (line 2)");
  });

  it('an `if` with a branch that is a tuple, named', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> { return v: if (k > 0) (1, 2) else null }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 2)");
  });

  it('a `??` of a tuple', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> {
        t = if (k > 0) (1, b: "x") else null
        return v: t ?? 3
      }
    `)).toThrow("Slot 'v' holds a tuple");
  });

  it('an `if` whose value is a tuple, as a named arg', () => {
    expect(() => compileTree(`
      f = (x: Anything) -> x
      @go = (k Integer) -> { return f(x: if (k > 0) (1, 2) else (3, 4)) }
    `)).toThrow("Slot 'x' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 3)");
  });

  it('a call of several values, as a named arg', () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2, k: "a" }
      f = (x: Anything) -> x
      @go = { return f(x: two()) }
    `)).toThrow("'two()' replies Integer, Integer, k: Text, and this takes one value (line 4)");
  });

  it('a call of several values, in a tuple held', () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2, k: "a" }
      @go = {
        ...z = (v: two(), w: 1)
        return z
      }
    `)).toThrow("'two()' replies Integer, Integer, k: Text, and this takes one value (line 4)");
  });

  it('a call of a lambda whose value is a tuple, as a reply\'s slot and as a named arg', () => {
    expect(() => compileTree(`
      @go = () -> {
        g = () -> (3, 4)
        return v: g()
      }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 4)");
    expect(() => compileTree(`
      f = (x: Anything) -> x
      @go = () -> {
        g = () -> (3, 4)
        return f(x: g())
      }
    `)).toThrow("Slot 'x' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 5)");
  });

  it('a call of a function replying a tuple it holds, named and positional, and a name bound to it', () => {
    const held = `
      held = () -> {
        ...t = (1, 2)
        return t
      }`;
    expect(() => compileTree(`${held}
      @go = () -> { return v: held() }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 6)");
    expect(() => compileTree(`${held}
      @go = () -> { return 1, held() }
    `)).toThrow("Slot 2 holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 6)");
    expect(() => compileTree(`${held}
      @go = () -> {
        t = held()
        return v: t
      }
    `)).toThrow("Slot 'v' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 8)");
  });

  it('super\'s args, named and positional', () => {
    expect(() => compileTree(`
      Box = (x Anything) -> *{ @get = { return x } }
      Sub = Box ^ (n Integer) -> *{
        super(x: (1, 2))
      }
      @go = { s = Sub(1); return s.get() }
    `)).toThrow("Slot 'x' holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 4)");
    expect(() => compileTree(`
      Box = (y Integer, x Anything) -> *{ @get = { return x } }
      Sub = Box ^ (n Integer) -> *{
        super(1, (1, 2))
      }
      @go = { s = Sub(1); return s.get() }
    `)).toThrow("Slot 2 holds a tuple, (Integer, Integer): a tuple's slot holds one value, never a tuple (line 4)");
  });
});

describe('a tuple of one positional slot', () => {
  const tree = compileTree(`
    @go = { return ((1), a: (3)) }
    @two = { return ((1, 2)) }
  `);

  it('is its value, in a slot', () => {
    const [one, a] = functionIn(tree, '@go').body.at(-1).fields;
    expect([one.expr.type, one.expr.value, a.key, a.value.type, a.value.value]).toEqual(['IntLiteral', '1', 'a', 'IntLiteral', '3']);
  });

  it('is the tuple it holds, as a whole reply', () => {
    const built = functionIn(tree, '@two').body.find(s => s.type === 'Assign');
    expect(built.value.args.map(x => x.expr.value)).toEqual(['1', '2']);
  });
});

// What stays: a tuple as a whole reply or a call's whole args, a spread in structuring, a
// destructure, an overload's tuple of functions, a term's value in a slot.
describe('a tuple standing whole', () => {
  it('compiles', () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2, k: "a" }
      f = (a Integer, k: Text) -> a
      g = (a Integer) -> a
      p = (x Text) -> x
      term Point(x: Integer, y: Integer)
      Box = (y Integer, x Integer) -> *{ @get = { return x } }
      Sub = Box ^ (n Integer, m Integer) -> *{
        super(n, m)
      }
      @whole = { return a: 1, b: "x" }
      @held = {
        ...t = two()
        return t
      }
      @args = {
        ...t = (1, k: "a")
        return f(t)
      }
      @written = { return f((1, k: "a")) }
      @spread = {
        ...t = two()
        return ...t, z: 3
      }
      @taken = {
        a, b, :k = two()
        return a, k: k
      }
      @overload = {
        h = (&g, &p)
        return h(1)
      }
      @term = { return v: Point(x: 1, y: 2) }
      @list = { return [1, 2], a: 3 }
      @ifWhole = (k Integer) -> { return if (k > 0) (1, a: 2) else (3, a: 4) }
      @superWhole = { s = Sub(1, 2); return s.get() }
      made = () -> {
        ...t = (1, 2)
        return t
      }
      @madeWhole = { return made() }
      @madeBound = {
        t = made()
        return t
      }
      @lambdaWhole = {
        mk = () -> (3, 4)
        return mk()
      }
      @overloadCall = {
        k = () -> (&g, &p)
        return w: 1, v: k()
      }
    `)).not.toThrow();
  });
});
