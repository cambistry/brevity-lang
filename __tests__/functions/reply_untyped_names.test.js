import { expectBehavior, compileSource } from '../helpers.js';

// A reply names a local (`return :r`) of anything (a call of a function replying its `Anything`
// param): its value goes out tagged with its own type, as for a typed one.

describe('a reply of an untyped local, by name', () => {
  const script = `
    id = (x Anything) -> x

    @lambda = (n Integer) -> {
      f = (x Anything) -> x
      r = f(n)
      return :r
    }

    @mixed = (n Integer) -> {
      f = (x Anything) -> x
      r = f(n)
      return 1, :r
    }

    @private = (n Integer) -> {
      r = id(n)
      return :r
    }

    plain = Text.split("a b", " ")
    @spelled = (i Integer) -> {
      r = if (i >= 0) List.at(plain, i) ?? "?" else "?"
      s Text = r as Text
      return :s
    }
  `;

  it('a lambda\'s reply', async () => {
    await expectBehavior(script, { input: { id: '1', op: { lambda: 5 }, ty: 'Integer', fr: 'c' } }, { output: { id: '1', re: { r: 5 }, ty: { r: 'Integer' }, to: 'c' } });
  });

  it('beside a positional value', async () => {
    await expectBehavior(script, { input: { id: '2', op: { mixed: 6 }, ty: 'Integer', fr: 'c' } }, { output: { id: '2', re: [1, { r: 6 }], ty: ['Integer', { r: 'Integer' }], to: 'c' } });
  });

  it('a private function\'s reply', async () => {
    await expectBehavior(script, { input: { id: '3', op: { private: 7 }, ty: 'Integer', fr: 'c' } }, { output: { id: '3', re: { r: 7 }, ty: { r: 'Integer' }, to: 'c' } });
  });

  // An element of a List of no type written is anything, and so is an \`if\` with it as a branch.
  it('an `if` with a branch of anything', async () => {
    await expectBehavior(script, { input: { id: '4', op: { spelled: 1 }, ty: 'Integer', fr: 'c' } }, { output: { id: '4', ty: { s: 'Text' }, re: { s: 'b' }, to: 'c' } });
  });
});

// A bind of a param of anything holds its value: an actor's is asked for the type it's bound as
// (`$as`), any other value is itself. Bound as anything, it's the value whatever it is.
describe('a bind of a param of anything', () => {
  const script = `
    Box = *{
      @get = { return 2 }
      @add = (k Integer) -> { return k + 2 }
    }
    @untyped = (an Anything) -> {
      v = an
      return v
    }
    @typed = (an Anything) -> {
      v Anything = an
      return v
    }
    @narrowed = (an Anything) -> {
      v Integer = an
      return v
    }
    @text = (an Anything) -> {
      v Text = an
      return v
    }
    viaPrivate = (an Anything) -> {
      v = an
      return v
    }
    @private = { return viaPrivate(1) }
    K = *{
      @f = (an Anything) -> {
        v = an
        return v
      }
    }
    k = K()
    @inClass = { return k.f("x") }
    @actor = {
      b = Box()
      return @untyped(b)
    }
    @called = {
      b = Box()
      w = @untyped(b)
      return w.get()
    }
    @calledWithArg = {
      b = Box()
      w = @untyped(b)
      return w.add(5)
    }
    @calledRemote = (a Anything) -> {
      w = @untyped(a)
      return w.get()
    }
    @inLambda = {
      b = Box()
      f = () -> {
        w = @untyped(b)
        return w.get()
      }
      return f()
    }
    @inLambdaWithArg = {
      b = Box()
      f = () -> {
        w = @untyped(b)
        return w.add(5)
      }
      return f()
    }
    @inLambdaRemote = (a Anything) -> {
      f = () -> {
        w = @untyped(a)
        return w.get()
      }
      return f()
    }
  `;

  it('untyped, typed anything, narrowed to its type; a Text value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { untyped: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { typed: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { narrowed: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { text: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('in a private function and a class\'s function; an actor, bound and replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'private', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inClass', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'actor', fr: 'c' } },
      { output: { id: '3', re: '#<:~Box:1>', ty: ':~Box', to: 'c' } },
    );
  });

  it("a call on an actor replied through anything reaches it: ours, with an arg, and another's address", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'calledWithArg', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { calledRemote: '#<ext>' }, ty: '*', fr: 'c' } },
      { output: expect.objectContaining({ op: 'get', to: 'ext' }) },
    );
  });

  it("a lambda's call on an actor replied through anything reaches it: ours, with an arg, and another's address", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inLambda', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inLambdaWithArg', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { inLambdaRemote: '#<ext>' }, ty: '*', fr: 'c' } },
      { output: expect.objectContaining({ op: 'get', to: 'ext' }) },
    );
  });
});

// A bind of the actor's cell, a type written or not, holds its value.
describe('a bind of a cell', () => {
  const script = `
    c *Integer = 1
    t *Text = "x"
    @untyped = {
      v = c
      return v
    }
    @text = {
      v = t
      return v
    }
    viaPrivate = {
      v = c
      return v
    }
    @private = { return viaPrivate() }
  `;

  it('untyped, of an Integer and a Text; in a private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untyped', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'text', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'private', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});

// A bind of arithmetic on names a destructure of an own call gives: typed by the reply's
// types, as the names are.
describe('a bind of arithmetic on destructured names', () => {
  const script = `
    pair = (n Integer) -> {
      return n, d: 2
    }

    @parts = (n Integer) -> {
      a, :d = pair(n)
      r = a + d
      return :r
    }

    @typed = (n Integer) -> {
      f = (x Anything) -> x
      r Integer = f(n) + 1
      return :r
    }
  `;

  it('takes the reply\'s types', async () => {
    await expectBehavior(script, { input: { id: '1', op: { parts: 4 }, ty: 'Integer', fr: 'c' } }, { output: { id: '1', ty: { r: 'Integer' }, re: { r: 6 }, to: 'c' } });
  });

  it('takes the type written where nothing types it', async () => {
    await expectBehavior(script, { input: { id: '2', op: { typed: 4 }, ty: 'Integer', fr: 'c' } }, { output: { id: '2', ty: { r: 'Integer' }, re: { r: 5 }, to: 'c' } });
  });
});

// Arithmetic on an \`Anything\` has no type to know, so a bind of it with no type written is
// refused: of the arithmetic, or of a call replying it.
// An element of a rest param's values is anything, replied with its own type.
describe('a reply of a rest param\'s element', () => {
  const script = `
    @bare = (...args) -> { return args[0] }
    @pos = (...args) -> { return v: args[0] }
    @named = (...args) -> { return v: args["k"] }
    @other = (...xs) -> { return xs[1] }
    firstOf = (...xs) -> { return xs[0] }
    @viaFn = (x Integer) -> { return firstOf("y", x) }
    f = (x Integer) -> {
      if x > 0 { return x }
      return x, x
    }
    @first = (x Integer) -> {
      a Integer, ... = f(x)
      return a
    }
  `;

  it('read by place, positional', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { bare: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('read by place, named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pos: ['x', 5] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: { v: 'x' }, ty: { v: 'Text' }, to: 'c' } },
    );
  });

  it('read by key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { named: { k: true } }, ty: { k: 'Boolean' }, fr: 'c' } },
      { output: { id: '1', re: { v: true }, ty: { v: 'Boolean' }, to: 'c' } },
    );
  });

  it('a rest param of any name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { other: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('a private function\'s rest param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaFn: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a call of either arity, its first value taken', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { first: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { first: -2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: -2, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a reply\'s value nothing types', () => {
  it('a call of a function that may reply more than one value, bound to one, is refused', () => {
    expect(() => compileSource(`
      f = (x Integer) -> {
        if x > 0 { return x }
        return x, x
      }
      @a = (x Integer) -> {
        a Integer = f(x)
        return a
      }
    `)).toThrow("'f()' replies 1 or 2 values, and this takes one value");
  });

  it('is refused, a positional one', () => {
    expect(() => compileSource(`
      g *Function = (x Integer) -> x + 1
      @go = { return g(1), 2 }
    `)).toThrow("A reply's value has no type: nothing gives one (line 3). Write it: 'v T = …', then reply v");
  });

  it('is refused, a named one', () => {
    expect(() => compileSource(`
      g *Function = (x Integer) -> x + 1
      @go = { return r: g(1) }
    `)).toThrow("A reply's 'r' has no type: nothing gives one (line 3). Write it: 'v T = …', then reply v");
  });

  it('is typed by what it\'s written as', () => {
    expect(() => compileSource(`
      g *Function = (x Integer) -> x + 1
      @go = { return r: g(1) as Integer }
    `)).not.toThrow();
  });
});

describe('a bind of a value nothing types', () => {
  it('is refused, of arithmetic on a lambda\'s reply', () => {
    expect(() => compileSource(`
      @u = (n Integer) -> {
        f = (x Anything) -> x
        r = f(n) + 1
        return :r
      }
    `)).toThrow(/'r' needs a type/);
  });

  it('is refused, of a call replying arithmetic on an `Anything` param', () => {
    expect(() => compileSource(`
      inc = (x Anything) -> x + 1
      @u = (n Integer) -> {
        r = inc(n)
        return :r
      }
    `)).toThrow(/'r' needs a type/);
  });

  it('is refused, of arithmetic on an `Anything` param in a lambda', () => {
    expect(() => compileSource(`
      @u = (n Integer) -> {
        f = (a Anything) -> { x = a * 2; x }
        r Integer = f(n)
        return :r
      }
    `)).toThrow(/'x' needs a type/);
  });
});

// A bind of a call takes the type its function replies, however it replies it: its braced body's
// last line, an \`if\` whose branch calls another function, a field of a value read as a type.
describe('a bind of a call, typed by its function\'s reply', () => {
  const script = `
    term Column(slug: Text)
    ascii = (t Text) -> {
      out *Text = ""
      out <- t
      out
    }
    first = (xs List[Text]) -> {
      total = List.size(xs)
      if (total == 0) "" else ascii(List.at(xs, 0) as Text)
    }

    @folded = (t Text) -> {
      r = ascii(t)
      return :r
    }

    @first = (t Text) -> {
      r = first([t])
      return :r
    }

    @slug = (t Text) -> {
      cols List[Column] = [Column(slug: t)]
      r = (List.at(cols, 0) as Column).slug
      return :r
    }
  `;

  it('its braced body\'s last line', async () => {
    await expectBehavior(script, { input: { id: '1', op: { folded: 'a' }, ty: 'Text', fr: 'c' } }, { output: { id: '1', ty: { r: 'Text' }, re: { r: 'a' }, to: 'c' } });
  });

  it('an `if` whose branch calls another function', async () => {
    await expectBehavior(script, { input: { id: '2', op: { first: 'b' }, ty: 'Text', fr: 'c' } }, { output: { id: '2', ty: { r: 'Text' }, re: { r: 'b' }, to: 'c' } });
  });

  it('a field of a value read as a type', async () => {
    await expectBehavior(script, { input: { id: '3', op: { slug: 'c' }, ty: 'Text', fr: 'c' } }, { output: { id: '3', ty: { r: 'Text' }, re: { r: 'c' }, to: 'c' } });
  });
});

// A name a dependency's reply gives, replied by a function: a bind of its call takes its type.
describe('a bind of a call replying a dependency\'s reply', () => {
  it('compiles', () => {
    expect(() => compileSource(`
      use Thing = "./thing" as *(a: Integer) -> {
        pair () -> (x: Integer)
      }
      t = Thing(a: 5)
      get = () -> {
        :x = t.pair()
        return x
      }
      @go = {
        r = get()
        return :r
      }
    `)).not.toThrow();
  });
});

// A bind of an actor takes its type from its value, as any bind does: a function replying one
// on each path, itself on one; an \`if\` of one on each branch.
describe('a bind of a call replying an actor', () => {
  it('compiles, of a function that calls itself', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> {
        @get = () -> value: n
      }
      deeper = (k Integer) -> if (k == 0) Counter(10) else deeper(k - 1)
      @go = (k Integer) -> {
        c = deeper(k)
        :value Integer = c.get()
        return :value
      }
    `)).not.toThrow();
  });

  it('compiles, of an `if` of an actor on each branch', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> {
        @get = () -> value: n
      }
      either = (big Boolean) -> if (big) Counter(100) else Counter(1)
      @go = (big Boolean) -> {
        c = if (big) Counter(7) else either(false)
        :value Integer = c.get()
        return :value
      }
    `)).not.toThrow();
  });
});
