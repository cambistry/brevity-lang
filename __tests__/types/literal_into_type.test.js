import { expectBehavior, compileSource } from '../helpers.js';

// A literal takes the numeric type declared where it's written, when that type is at least as
// wide as its own: an Integer literal a Decimal or a Float, a Decimal literal a Float
// (notes/typed-tree-2026-12-09.md, "Rules settled"; src/assignable.js). It is that type's value:
// each reply's arithmetic is the declared type's (`d + 0.5` a Decimal's, `f / 4.0e0` a Float's).
// In a bind, a default, a return, an arg and a term's field alike.
const script = `
  term T(d: Decimal, f: Float)
  given = (d Decimal, f Float) -> { return d + 0.5, f / 4.0e0 }
  defaulted = (d Decimal = 2, f Float = 1.5) -> { return d + 0.5, f / 4.0e0 }
  intDecimal = () : Decimal -> { return 2 }
  intFloat = () : Float -> { return 2 }
  decimalFloat = () : Float -> { return 1.5 }
  @bind = {
    d Decimal = 2
    f Float = 2
    h Float = 1.5
    return d + 0.5, f / 4.0e0, h / 4.0e0
  }
  @expression = {
    e Float = 7 / 2
    d Decimal = 7 / 2
    return e, d
  }
  halved = (f Float) -> f
  divided = () : Float -> { return 7 / 2 }
  dividedDefault = (f Float = 7 / 2) -> f
  @expressionElsewhere = { return halved(7 / 2), divided(), dividedDefault() }
  @expressionField = (c Boolean) -> {
    t = T(d: 7 / 2, f: 7 / 2)
    g Float = if (c) 7 / 2 else 1
    return t.d, t.f, g
  }
  whole *Float = 7 / 2
  @whole = () -> whole
  @setWhole. = () -> { whole <- 9 / 2 }
  @big = {
    x Float = 9007199254740993
    return x
  }
  @default = { return defaulted() }
  @return = { return intDecimal() + 0.5, intFloat() / 4.0e0, decimalFloat() / 4.0e0 }
  @arg = { return given(2, 2) }
  @argDecimal = { return given(2, 1.5) }
  @field = {
    t = T(d: 2, f: 2)
    return t.d + 0.5, t.f / 4.0e0
  }
  @fieldDecimal = {
    t = T(d: 2, f: 1.5)
    return t.d + 0.5, t.f / 4.0e0
  }
`;

describe('a literal written where a wider type is declared', () => {
  it('a bind', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'bind', from: 'c' } }, { output: { id: '1', re: [2.5, 0.5, 0.375], ty: ['Decimal', 'Float', 'Float'], to: 'c' } });
  });

  // An expression of literals is worked out in its literals' type, then converted: 7 / 2 is an
  // Integer division, 3, and that is 3.0 as a Float.
  it('an expression of literals is worked out in its own type, then converted: a bind', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'expression', from: 'c' } }, { output: { id: '1', re: [3, 3], ty: ['Float', 'Decimal'], to: 'c' } });
  });

  it('an expression of literals, converted: an arg, a return and a default', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'expressionElsewhere', from: 'c' } }, { output: { id: '1', re: [3, 3, 3], ty: ['Float', 'Float', 'Float'], to: 'c' } });
  });

  it('an expression of literals, converted: a term\'s field and an if\'s branch', async () => {
    await expectBehavior(script, { input: { id: '1', op: [[true], 'expressionField'], ty: 'Boolean', from: 'c' } }, { output: { id: '1', re: [3, 3, 3], ty: ['Decimal', 'Float', 'Float'], to: 'c' } });
  });

  it('an expression of literals, converted: a cell, declared and written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole', from: 'c' } },
      { output: { id: '1', re: 3, ty: 'Float', to: 'c' } },
      { input: { id: '2', op: 'setWhole.', from: 'c' } },
      { input: { id: '3', op: 'whole', from: 'c' } },
      { output: { id: '3', re: 4, ty: 'Float', to: 'c' } },
    );
  });

  // An Integer literal is a Float by the type's conversion, rounding where a Float can't hold it.
  it('an Integer literal a Float can\'t hold exactly is converted, rounded', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'big', from: 'c' } }, { output: { id: '1', re: 9007199254740992, ty: 'Float', to: 'c' } });
  });

  it('a default', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'default', from: 'c' } }, { output: { id: '1', re: [2.5, 0.375], ty: ['Decimal', 'Float'], to: 'c' } });
  });

  it('a return', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'return', from: 'c' } }, { output: { id: '1', re: [2.5, 0.5, 0.375], ty: ['Decimal', 'Float', 'Float'], to: 'c' } });
  });

  it('an arg', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'arg', from: 'c' } }, { output: { id: '1', re: [2.5, 0.5], ty: ['Decimal', 'Float'], to: 'c' } });
    await expectBehavior(script, { input: { id: '2', op: 'argDecimal', from: 'c' } }, { output: { id: '2', re: [2.5, 0.375], ty: ['Decimal', 'Float'], to: 'c' } });
  });

  it('a term\'s field', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'field', from: 'c' } }, { output: { id: '1', re: [2.5, 0.5], ty: ['Decimal', 'Float'], to: 'c' } });
    await expectBehavior(script, { input: { id: '2', op: 'fieldDecimal', from: 'c' } }, { output: { id: '2', re: [2.5, 0.375], ty: ['Decimal', 'Float'], to: 'c' } });
  });
});

// An `if` whose branches are literals is a value of literals: each branch's takes the type
// declared where the `if` is written. So is a default of an expression of them.
const ifs = `
  term P(d: Decimal, f: Float)
  given = (d Decimal, f Float) -> { return d + 0.5, f / 4.0e0 }
  picked = (c Boolean) : Float -> if (c) 1 else 2.5
  defaulted = (f Float = 1 + 0.5) -> f / 4.0e0
  cell *Float = if (true) 1 else 2
  @bind = (c Boolean) -> {
    d Decimal = if (c) 1 else 2
    f Float = if (c) 1 else 2.5
    return d + 0.5, f / 4.0e0
  }
  @arg = (c Boolean) -> given(if (c) 1 else 2, if (c) 1 else 2.5)
  @return = (c Boolean) -> picked(c) / 4.0e0
  @field = (c Boolean) -> {
    p = P(d: if (c) 1 else 2, f: if (c) 1 else 2.5)
    return p.d + 0.5, p.f / 4.0e0
  }
  @cell = () -> cell / 4.0e0
  @set. = (c Boolean) -> { cell <- if (c) 1 else 2.5 }
  @default = () -> defaulted()
  either = (c Boolean) : Integer | Decimal -> if (c) 1 else 2.5
  taken = (x Integer | Decimal) -> x
  @unionBind = (c Boolean) -> {
    x Integer | Decimal = if (c) 1 else 2.5
    x
  }
  @unionReturn = (c Boolean) -> either(c)
  @unionArg = (c Boolean) -> taken(if (c) 1 else 2.5)
  @unionFloat = (c Boolean) -> {
    x Integer | Float = if (c) 1 else 2.5
    x
  }
`;

describe('an if of literals written where a wider type is declared', () => {
  it('a bind', async () => {
    await expectBehavior(ifs, { input: { id: '1', op: [[false], 'bind'], ty: 'Boolean', from: 'c' } }, { output: { id: '1', re: [2.5, 0.625], ty: ['Decimal', 'Float'], to: 'c' } });
  });

  it('an arg', async () => {
    await expectBehavior(ifs, { input: { id: '1', op: [[true], 'arg'], ty: 'Boolean', from: 'c' } }, { output: { id: '1', re: [1.5, 0.25], ty: ['Decimal', 'Float'], to: 'c' } });
  });

  it('a return', async () => {
    await expectBehavior(ifs, { input: { id: '1', op: [[true], 'return'], ty: 'Boolean', from: 'c' } }, { output: { id: '1', re: 0.25, ty: 'Float', to: 'c' } });
  });

  it('a term\'s field', async () => {
    await expectBehavior(ifs, { input: { id: '1', op: [[false], 'field'], ty: 'Boolean', from: 'c' } }, { output: { id: '1', re: [2.5, 0.625], ty: ['Decimal', 'Float'], to: 'c' } });
  });

  it('a cell, declared and written', async () => {
    await expectBehavior(ifs,
      { input: { id: '1', op: 'cell', from: 'c' } },
      { output: { id: '1', re: 0.25, ty: 'Float', to: 'c' } },
      { input: { id: '2', op: [[false], 'set.'], ty: 'Boolean', from: 'c' } },
      { input: { id: '3', op: 'cell', from: 'c' } },
      { output: { id: '3', re: 0.625, ty: 'Float', to: 'c' } },
    );
  });

  // Each branch's literal on its own: kept where the union holds its type, else widened.
  it('into a union, each branch\'s literal keeps its own type where the union holds it: a bind', async () => {
    await expectBehavior(ifs,
      { input: { id: '1', op: [[true], 'unionBind'], ty: 'Boolean', from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[false], 'unionBind'], ty: 'Boolean', from: 'c' } },
      { output: { id: '2', re: 2.5, ty: 'Decimal', to: 'c' } },
    );
  });

  it('into a union: a return', async () => {
    await expectBehavior(ifs,
      { input: { id: '1', op: [[true], 'unionReturn'], ty: 'Boolean', from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[false], 'unionReturn'], ty: 'Boolean', from: 'c' } },
      { output: { id: '2', re: 2.5, ty: 'Decimal', to: 'c' } },
    );
  });

  it('into a union: an arg', async () => {
    await expectBehavior(ifs,
      { input: { id: '1', op: [[true], 'unionArg'], ty: 'Boolean', from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[false], 'unionArg'], ty: 'Boolean', from: 'c' } },
      { output: { id: '2', re: 2.5, ty: 'Decimal', to: 'c' } },
    );
  });

  it('into a union, a literal it doesn\'t hold widened to a member that takes it', async () => {
    await expectBehavior(ifs,
      { input: { id: '1', op: [[true], 'unionFloat'], ty: 'Boolean', from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[false], 'unionFloat'], ty: 'Boolean', from: 'c' } },
      { output: { id: '2', re: 2.5, ty: 'Float', to: 'c' } },
    );
  });

  it('a default of an expression of literals', async () => {
    await expectBehavior(ifs, { input: { id: '1', op: 'default', from: 'c' } }, { output: { id: '1', re: 0.375, ty: 'Float', to: 'c' } });
  });
});

describe('a literal where a narrower type is declared', () => {
  it('is refused in a bind', () => {
    expect(() => compileSource(`
      @f = {
        x Integer = 1.5
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Decimal");
  });

  it('is refused in a default', () => {
    expect(() => compileSource(`
      @f = (x Integer = 1.5) -> { return x }
    `)).toThrow("Param 'x': its default is a Decimal, and it takes an Integer");
  });

  it('is refused in a return', () => {
    expect(() => compileSource(`
      @f = () : Integer -> { return 1.5 }
    `)).toThrow("'@f' declares 'Integer', and a path returns Decimal");
  });

  it('is refused in an arg', () => {
    expect(() => compileSource(`
      g = (x Integer) -> { return x }
      @f = { return g(1.5) }
    `)).toThrow("'g()' positional arg 1: 'Decimal' is not assignable to 'Integer'");
  });

  it('is refused in a term\'s field', () => {
    expect(() => compileSource(`
      term T(x: Integer)
      @f = { return T(x: 1.5) }
    `)).toThrow("Type construction 'T(...)' named arg 'x': 'Decimal' is not assignable to 'Integer'");
  });

  it('a Float literal goes into no other type', () => {
    expect(() => compileSource(`
      @f = {
        x Decimal = 1.5e0
        return x
      }
    `)).toThrow("Cannot bind 'x Decimal' to a value that is Float");
  });

  it('is refused in an if of literals, as each branch\'s literal would be', () => {
    expect(() => compileSource(`
      @f = (c Boolean) -> {
        x Integer = if (c) 1 else 2.5
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that can be Integer | Decimal");
  });

  it('is refused in an arg of an if of literals', () => {
    expect(() => compileSource(`
      g = (x Integer) -> { return x }
      @f = (c Boolean) -> g(if (c) 1 else 2.5)
    `)).toThrow("'g()' positional arg 1: 'Integer | Decimal' is not assignable to 'Integer'");
  });

  it('is refused in a return of an if of literals', () => {
    expect(() => compileSource(`
      @f = (c Boolean) : Decimal -> if (c) 1 else 2.5e0
    `)).toThrow("'@f' declares 'Decimal', and a path returns Integer | Float");
  });

  it('is refused in a cell write of an if of literals', () => {
    expect(() => compileSource(`
      x *Integer = 0
      @f. = (c Boolean) -> { x <- if (c) 1 else 2.5 }
    `)).toThrow("Cannot set 'x *Integer' to a value that is Integer | Decimal");
  });

  it('is refused in a default of an expression of literals', () => {
    expect(() => compileSource(`
      @f = (x Integer = 1 + 0.5) -> { return x }
    `)).toThrow("Param 'x': its default is a Decimal, and it takes an Integer");
  });
});
