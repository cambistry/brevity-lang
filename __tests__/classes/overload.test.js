import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Constructor overloading and optional args
//
// Every constructor binding is an Overload — an ordered list of clauses.
//   = creates a new overload (single clause)
//   << appends a clause (tail — tried last)
// Dispatch: first match wins, so place more-specific clauses before general ones.
// Optional args: if a missing arg can be supplied by a default, the match succeeds.
// Duplicate = on the same name is a redefinition error.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation: basic constructor overload forms ────────────────────────────

describe('constructor overload — compilation', () => {
  it('single clause with = compiles', () => {
    expect(() => compileSource(`
      Pair = (a Integer, b Integer) -> *{
        @sum = () -> total: (a + b)
      }
      @test = { p = Pair(1, 2); :total = p.sum(); return :total as Integer }
    `)).not.toThrow();
  });

  it('<< appends constructor clause — compiles', () => {
    expect(() => compileSource(`
      Box = (value Integer) -> *{
        @get = () -> result: value
      }
      Box << (label Text) -> *{
        @get = () -> result: 0
      }
      @test = { b = Box(42); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('duplicate = on same constructor name is a redefinition error', () => {
    expect(() => compileSource(`
      Box = (value Integer) -> *{
        @get = () -> result: value
      }
      Box = (label Text) -> *{
        @get = () -> result: 0
      }
      @test = () -> 1
    `)).toThrow();
  });

  it('<< without prior = is an error', () => {
    expect(() => compileSource(`
      Box << (value Integer) -> *{
        @get = () -> result: value
      }
      @test = () -> 1
    `)).toThrow();
  });
});

// ── Compilation: lineal constructor overload ─────────────────────────────────

describe('constructor overload — lineal form — compilation', () => {
  it('a lineal class, then a lineal << clause, compiles', () => {
    expect(() => compileSource(`
      Box = *(
        value Integer
      ) -->
        @get = () -> result: value
      end Box

      Box << *(
        label Text
      ) -->
        @get = () -> result: 0
      end Box

      @test = { b = Box(42); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('lineal duplicate = on same constructor is a redefinition error', () => {
    expect(() => compileSource(`
      Box = *(
        value Integer
      ) -->
        @get = () -> result: value
      end Box

      Box = *(
        label Text
      ) -->
        @get = () -> result: 0
      end Box

      @test = () -> 1
    `)).toThrow();
  });
});

describe('class overload — runtime', () => {
  const script = String.raw`
    \ constructor overload — << append — runtime
    Wrapper = (value Integer) -> *{
      @get = () -> result: value
      @kind = () -> result: "integer"
    }
    Wrapper << (label Text) -> *{
      @get = () -> result: 0
      @kind = () -> result: "text"
    }

    @testInteger = () -->
      w = Wrapper(42)
      :result = w.get()
      return :result as Integer
    end @testInteger

    @testText = () -->
      w = Wrapper("hello")
      :result = w.kind()
      return :result as Text
    end @testText

    \ constructor overload — arity dispatch — runtime
    Point = (x Integer) -> *{
      @coords = () -> result: x
    }
    Point << (x Integer, y Integer) -> *{
      @coords = () -> result: (x + y)
    }
    Point << (x Integer, y Integer, z Integer) -> *{
      @coords = () -> result: (x + y + z)
    }

    @test1d = () -->
      p = Point(5)
      :result = p.coords()
      return :result as Integer
    end @test1d

    @test2d = () -->
      p = Point(3, 4)
      :result = p.coords()
      return :result as Integer
    end @test2d

    @test3d = () -->
      p = Point(1, 2, 3)
      :result = p.coords()
      return :result as Integer
    end @test3d

    \ constructor overload — lineal form — runtime
    Container = *(
      value Integer
    ) -->
      @get = () -> result: value
    end Container

    Container << *(
      label Text
    ) -->
      @get = () -> result: 0
      @label = () -> result: label
    end Container

    @testInt = () -->
      c = Container(99)
      :result = c.get()
      return :result as Integer
    end @testInt

    @testLabel = () -->
      c = Container("hello")
      :result = c.label()
      return :result as Text
    end @testLabel

    \ constructor overload — subclasses — runtime
    Base = (a Integer) -> *{
      @get = () -> result: a
    }

    Sub = Base ^ (a Integer, b Integer) -> *{
      super(a)
      @sum = () -> result: (a + b)
    }
    Sub << Base ^ (a Integer, b Text) -> *{
      super(a)
      @sum = () -> result: a
    }

    @testIntSub = () -->
      s = Sub(3, 7)
      :result = s.sum()
      return :result as Integer
    end @testIntSub

    @testTextSub = () -->
      s = Sub(3, "hello")
      :result = s.sum()
      return :result as Integer
    end @testTextSub

    \ constructor optional args — delimited form
    \ typed positional default

    Pair = (a Integer, b Integer = 0) -> *{
      @sum = () -> total: (a + b)
    }

    \ inferred positional default

    Offset = (a Integer, b=10) -> *{
      @sum = () -> total: (a + b)
    }

    \ named default

    Labeled = (label: Text = "unnamed") -> *{
      @get = () -> label: label
    }

    @testPairBoth = () -->
      p = Pair(3, 4)
      :total = p.sum()
      return :total as Integer
    end @testPairBoth

    @testPairDefault = () -->
      p = Pair(3)
      :total = p.sum()
      return :total as Integer
    end @testPairDefault

    @testOffsetBoth = () -->
      p = Offset(5, 20)
      :total = p.sum()
      return :total as Integer
    end @testOffsetBoth

    @testOffsetDefault = () -->
      p = Offset(5)
      :total = p.sum()
      return :total as Integer
    end @testOffsetDefault

    @testLabeledProvided = () -->
      l = Labeled(label: "hello")
      :label = l.get()
      return :label as Text
    end @testLabeledProvided

    @testLabeledDefault = () -->
      l = Labeled()
      :label = l.get()
      return :label as Text
    end @testLabeledDefault

    \ constructor optional args — mixed
    Config = (a Text, b=15, c: Text, d: = 20) -> *{
      @info = () -> result: (b + d)
      @label = () -> result: (a + " " + c)
    }

    @testAllProvided = () -->
      cfg = Config("x", 5, c: "y", d: 10)
      :result = cfg.info()
      return :result as Integer
    end @testAllProvided

    @testDefaultsUsed = () -->
      cfg = Config("x", c: "y")
      :result = cfg.info()
      return :result as Integer
    end @testDefaultsUsed

    @testLabels = () -->
      cfg = Config("hello", c: "world")
      :result = cfg.label()
      return :result as Text
    end @testLabels

    \ constructor optional args — lineal form
    Item = *(
      query Text
      xyz: = "pdq"
    ) -->
      @getQuery = () -> result: query
      @getXyz = () -> result: xyz
    end Item

    @testLinealProvided = () -->
      i = Item("search", xyz: "custom")
      :result = i.getXyz()
      return :result as Text
    end @testLinealProvided

    @testLinealDefault = () -->
      i = Item("search")
      :result = i.getXyz()
      return :result as Text
    end @testLinealDefault

    @testLinealQuery = () -->
      i = Item("hello")
      :result = i.getQuery()
      return :result as Text
    end @testLinealQuery

    \ Function() — empty overload — runtime
    Shape = Function()
    Shape << (side Integer) -> *{
      @area = () -> result: (side * side)
      @kind = () -> result: "square"
    }
    Shape << (width Integer, height Integer) -> *{
      @area = () -> result: (width * height)
      @kind = () -> result: "rect"
    }

    @testSquare = () -->
      s = Shape(5)
      :result = s.area()
      return :result as Integer
    end @testSquare

    @testRect = () -->
      s = Shape(3, 4)
      :result = s.area()
      return :result as Integer
    end @testRect

    @testSquareKind = () -->
      s = Shape(5)
      :result = s.kind()
      return :result as Text
    end @testSquareKind

    @testRectKind = () -->
      s = Shape(3, 4)
      :result = s.kind()
      return :result as Text
    end @testRectKind

    \ constructor overload — a typed name picks its clause
    @byName = (t Text) -> { Wrapper(t).kind() }
    @byBind = {
      s Text = "a"
      w = Wrapper(s)
      return w.kind()
    }
    \ an exact clause beats a widening one before it
    D = (x Decimal) -> *{ @get = { "dec" } }
    D << (n Integer) -> *{ @get = { "int" } }
    @exact = { return D(3).get() }
    @exactName = (n Integer) -> { D(n).get() }
    \ in a lambda
    C = (n Integer) -> *{ @get = { n } }
    C << (t Text) -> *{ @get = { 4 } }
    @inLambda = (t Text) -> {
      h = (x Text) -> { C(x).get() }
      return h(t)
    }
  `;

  it('constructor overload — a Text param picks the Text clause', async () => {
    await expectBehavior(script,
      { input: { id: '20', op: { byName: 'ab' }, ty: 'Text', fr: 'c' } },
      { output: { id: '20', ty: { result: 'Text' }, re: { result: 'text' }, to: 'c' } },
    );
  });

  it('constructor overload — a bound Text name picks the Text clause', async () => {
    await expectBehavior(script,
      { input: { id: '21', op: 'byBind', fr: 'c' } },
      { output: { id: '21', ty: { result: 'Text' }, re: { result: 'text' }, to: 'c' } },
    );
  });

  it('constructor overload — the exact clause beats a widening one before it', async () => {
    await expectBehavior(script,
      { input: { id: '22', op: 'exact', fr: 'c' } },
      { output: { id: '22', re: 'int', ty: 'Text', to: 'c' } },
    );
  });

  it('constructor overload — an Integer name takes the exact clause too', async () => {
    await expectBehavior(script,
      { input: { id: '24', op: { exactName: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '24', re: 'int', ty: 'Text', to: 'c' } },
    );
  });

  it('constructor overload — a Text name in a lambda picks the Text clause', async () => {
    await expectBehavior(script,
      { input: { id: '23', op: { inLambda: 'ab' }, ty: 'Text', fr: 'c' } },
      { output: { id: '23', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  // ── Runtime: << appends constructor clause ───────────────────────────────────

  it('constructor overload — << append — runtime — integer arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testInteger', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('constructor overload — << append — runtime — text arg matches appended clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testText', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'text' }, to: 'c' } },
    );
  });

  // ── Runtime: arity-based constructor dispatch ───────────────────────────────

  it('constructor overload — arity dispatch — runtime — 1-arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'test1d', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });

  it('constructor overload — arity dispatch — runtime — 2-arg matches second clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'test2d', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('constructor overload — arity dispatch — runtime — 3-arg matches third clause', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'test3d', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  // ── Runtime: lineal constructor overload ─────────────────────────────────────

  it('constructor overload — lineal form — runtime — integer arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testInt', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 99 }, to: 'c' } },
    );
  });

  it('constructor overload — lineal form — runtime — text arg matches appended clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testLabel', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } },
    );
  });

  // ── Runtime: subclass constructor overload ────────────────────────────────────

  it('constructor overload — subclasses — runtime — integer subclass arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testIntSub', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 10 }, to: 'c' } },
    );
  });

  it('constructor overload — subclasses — runtime — text subclass arg matches appended clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testTextSub', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Constructor optional args and overloading
  // ═══════════════════════════════════════════════════════════════════════════════
  
  // ── Delimited form: (params) -> *{ body } ────────────────────────────────────

  it('constructor optional args — delimited form — typed positional — both provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testPairBoth', fr: 'c' } },
      { output: { id: '1', 'ty': { total: 'Integer' }, re: { total: 7 }, to: 'c' } },
    );
  });

  it('constructor optional args — delimited form — typed positional — default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testPairDefault', fr: 'c' } },
      { output: { id: '2', 'ty': { total: 'Integer' }, re: { total: 3 }, to: 'c' } },
    );
  });

  it('constructor optional args — delimited form — inferred positional — both provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testOffsetBoth', fr: 'c' } },
      { output: { id: '3', 'ty': { total: 'Integer' }, re: { total: 25 }, to: 'c' } },
    );
  });

  it('constructor optional args — delimited form — inferred positional — default 10 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'testOffsetDefault', fr: 'c' } },
      { output: { id: '4', 'ty': { total: 'Integer' }, re: { total: 15 }, to: 'c' } },
    );
  });

  it('constructor optional args — delimited form — named — provided', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'testLabeledProvided', fr: 'c' } },
      { output: { id: '5', 'ty': { label: 'Text' }, re: { label: 'hello' }, to: 'c' } },
    );
  });

  it('constructor optional args — delimited form — named — default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'testLabeledDefault', fr: 'c' } },
      { output: { id: '6', 'ty': { label: 'Text' }, re: { label: 'unnamed' }, to: 'c' } },
    );
  });

  // ── Mixed positional + named optional ───────────────────────────────────────

  it('constructor optional args — mixed — all args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testAllProvided', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } },
    );
  });

  it('constructor optional args — mixed — optional positional + named use defaults', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testDefaultsUsed', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 35 }, to: 'c' } },
    );
  });

  it('constructor optional args — mixed — text params passed through correctly', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testLabels', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } },
    );
  });

  // ── Lineal constructor form ─────────────────────────────────────────────────

  it('constructor optional args — lineal form — lineal — named arg provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLinealProvided', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'custom' }, to: 'c' } },
    );
  });

  it('constructor optional args — lineal form — lineal — named arg defaults', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testLinealDefault', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'pdq' }, to: 'c' } },
    );
  });

  it('constructor optional args — lineal form — lineal — positional arg works', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testLinealQuery', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — 1-arg matches square clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testSquare', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 25 }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — 2-arg matches rect clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testRect', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 12 }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — square kind returns "square"', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testSquareKind', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'square' }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — rect kind returns "rect"', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'testRectKind', fr: 'c' } },
      { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'rect' }, to: 'c' } },
    );
  });
});

// ── Compilation checks ──────────────────────────────────────────────────────

describe('constructor optional args — compilation', () => {
  it('positional default after required compiles', () => {
    expect(() => compileSource(`
      C = (a Integer, b Integer = 0) -> *{
        @get = () -> result: a
      }
      @test = { c = C(1); :result = c.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('inferred type from default compiles', () => {
    expect(() => compileSource(`
      C = (a Integer, b=0) -> *{
        @get = () -> result: a
      }
      @test = { c = C(1); :result = c.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('named default compiles', () => {
    expect(() => compileSource(`
      C = (label: Text = "hi") -> *{
        @get = () -> result: label
      }
      @test = { c = C(); :result = c.get(); return :result as Text }
    `)).not.toThrow();
  });

  it('a literal where a param goes is a value, which a class\'s params match none of', () => {
    expect(() => compileSource(`
      C = (label: "hi") -> *{
        @get = () -> result: label
      }
      @test = { c = C(); :result = c.get(); return :result as Text }
    `)).toThrow("'C': a class's params match no values; a default is written 'label: = …'");
  });

  it('named := default compiles', () => {
    expect(() => compileSource(`
      C = (label: = "hi") -> *{
        @get = () -> result: label
      }
      @test = { c = C(); :result = c.get(); return :result as Text }
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Function() — empty constructor overload initialization
//
// Function() creates an empty overload with zero clauses.
// All clauses are added via <<.
// ═══════════════════════════════════════════════════════════════════════════════

describe('Function() — empty overload — compilation', () => {
  it('Function() compiles', () => {
    expect(() => compileSource(`
      Box = Function()
      Box << (value Integer) -> *{
        @get = () -> result: value
      }
      @test = { b = Box(42); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('Function() with multiple << clauses compiles', () => {
    expect(() => compileSource(`
      Box = Function()
      Box << (value Integer) -> *{
        @get = () -> result: value
      }
      Box << (label Text) -> *{
        @get = () -> result: 0
      }
      @test = { b = Box(42); :result = b.get(); return :result as Integer }
    `)).not.toThrow();
  });

  it('bare Function() with no clauses compiles', () => {
    expect(() => compileSource(`
      Box = Function()
      @test = () -> 1
    `)).not.toThrow();
  });
});
