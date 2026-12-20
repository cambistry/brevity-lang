import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Function overloading and optional args
//
// Every function binding is an Overload — an ordered list of clauses.
//   = creates a new overload (single clause)
//   << appends a clause (tail — tried last)
// Dispatch: first match wins, so place more-specific clauses before general ones.
// Optional args: if a missing arg can be supplied by a default, the match succeeds.
// Duplicate = on the same name is a redefinition error.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation: basic overload forms ───────────────────────────────────────

describe('overload — compilation', () => {
  it('single clause with = compiles', () => {
    expect(() => compileSource(`
      @ping = () -> answer: 1
    `)).not.toThrow();
  });

  it('<< appends clause — compiles', () => {
    expect(() => compileSource(`
      @calc = (a Integer) -> result: a
      @calc << (a Integer, b Integer) -> result: (a + b)
    `)).not.toThrow();
  });

  it('duplicate = on same name is a redefinition error', () => {
    expect(() => compileSource(`
      @calc = (a Integer) -> result: a
      @calc = (a Integer, b Integer) -> result: (a + b)
    `)).toThrow();
  });

  it('<< without prior = is an error', () => {
    expect(() => compileSource(`
      @calc << (a Integer) -> result: a
    `)).toThrow();
  });
});

// ── Compilation: lineal form ────────────────────────────────────────────────

describe('overload — lineal form — compilation', () => {
  it('lineal = followed by lineal << compiles', () => {
    expect(() => compileSource(`
      add = (
        a Integer
      ) -->
        return result: a
      end add

      add << (
        a Integer
        b Integer
      ) -->
        result Integer = a + b
        return result: result
      end add
    `)).not.toThrow();
  });

  it('lineal duplicate = on same name is a redefinition error', () => {
    expect(() => compileSource(`
      add = (
        a Integer
      ) -->
        return result: a
      end add

      add = (
        a Integer
        b Integer
      ) -->
        result Integer = a + b
        return result: result
      end add
    `)).toThrow();
  });
});

// ── Compilation: sugared form ───────────────────────────────────────────────

describe('overload — sugared form — compilation', () => {
  it('sugared = followed by sugared << compiles', () => {
    expect(() => compileSource(`
      @calc = (a Integer) -> result: a
      @calc << (a Integer, b Integer) -> result: (a + b)
    `)).not.toThrow();
  });
});

// ── Compilation: private function overloads ──────────────────────────────────

describe('overload — private functions — compilation', () => {
  it('private delimited overload compiles', () => {
    expect(() => compileSource(`
      fn = (a Integer) -> { a }
      fn << (a Integer, b Integer) -> { a + b }
      @test = { result Integer = fn(1, 2); return :result }
    `)).not.toThrow();
  });

  it('private duplicate = is a redefinition error', () => {
    expect(() => compileSource(`
      fn = (a Integer) -> { a }
      fn = (a Integer, b Integer) -> { a + b }
      @test = { result Integer = fn(1); return :result }
    `)).toThrow();
  });
});

describe('overload — runtime', () => {
  const script = String.raw`
    \ overload — << append — runtime
    @calc = (a Integer) -> result: a
    @calc << (a Integer, b Integer) -> result: (a + b)
    @calc << (a Integer, b Integer, c Integer) -> result: (a + b + c)

    \ overload — lineal form — runtime
    add = (
      a Integer
    ) -->
      return result: a
    end add

    add << (
      a Integer
      b Integer
    ) -->
      result Integer = a + b
      return result: result
    end add

    \ overload — lambda — runtime
    @testLambdaAppend = () -->
      fn = (a Integer) -> { a * 2 }
      fn << (a Integer, b Integer) -> { a + b }
      r1 Integer = fn(5)
      r2 Integer = fn(3, 4)
      return result: (r1 + r2)
    end @testLambdaAppend

    \ overload — mixed forms — runtime
    @echo = (msg: Text) -> result: msg
    @echo << (msg: Integer) -> result: "number"

    @testText = () -->
      :result Text = @echo(msg: "hi")
      return :result
    end @testText

    @testNumber = () -->
      :result Text = @echo(msg: 42)
      return :result
    end @testNumber

    \ Function() — empty overload — runtime
    @calc5 = Function()
    @calc5 << (a Integer) -> result: a
    @calc5 << (a Integer, b Integer) -> result: (a + b)
    @calc5 << (a Integer, b Integer, c Integer) -> result: (a + b + c)

    \ Function() — empty overload called with no clauses
    @noop = Function()

    \ Function() — lambda empty overload — runtime
    @testAllAppend = () -->
      fn = Function()
      fn << (a Integer) -> { a * 2 }
      fn << (a Integer, b Integer) -> { a + b }
      r1 Integer = fn(5)
      r2 Integer = fn(3, 4)
      return result: (r1 + r2)
    end @testAllAppend

    \ Function() and () — a lambda empty overload's call, the reply
    @localEmpty = (k Integer) -> {
      f = Function()
      f << (n Integer) -> n + 1
      return f(k)
    }
    @localParens = (k Integer) -> {
      f = ()
      f << (n Integer) -> n + 1
      return f(k)
    }

    \ overload — arity dispatch
    @calc8 = (
      a Integer
    ) -->
      return (result: a)
    end @calc8

    @calc8 << (
      a Integer
      b Integer
    ) -->
      result Integer = a + b
      return (result: result)
    end @calc8

    @calc8 << (
      a Integer
      b Integer
      c Integer
    ) -->
      result Integer = a + b + c
      return (result: result)
    end @calc8

    \ overload — optional positional args fill gaps
    @add = (
      a Integer
      b Integer = 0
    ) -->
      result Integer = a + b
      return (result: result)
    end @add

    @add << (
      a Integer
      b Integer
      c Integer
    ) -->
      result Integer = a + b + c
      return (result: result)
    end @add

    \ overload — optional named args
    @greet = (
      name: Text
      greeting: Text = "hello"
    ) -->
      return result: (greeting + " " + name)
    end @greet

    @greet << (
      name: Text
      greeting: Text
      punctuation: Text
    ) -->
      return result: (greeting + " " + name + punctuation)
    end @greet

    \ overload — lambda with optional args
    @testBothProvided = () -->
      fn = (a Integer, b Integer = 10) -> { a + b }
      result Integer = fn(3, 5)
      return :result
    end @testBothProvided

    @testDefaultUsed = () -->
      fn = (a Integer, b Integer = 10) -> { a + b }
      result Integer = fn(3)
      return :result
    end @testDefaultUsed

    @testNamedDefault = () -->
      fn = (a: Integer, b: Integer = 99) -> { a + b }
      result Integer = fn(a: 1, b: 2)
      return :result
    end @testNamedDefault

    @testNamedDefaultOmitted = () -->
      fn = (a: Integer, b: Integer = 99) -> { a + b }
      result Integer = fn(a: 1)
      return :result
    end @testNamedDefaultOmitted

    \ overload — private lineal functions with defaults
    combine = (
      a Integer
      b=1000
    ) -->
      result Integer = a + b
      return result: result
    end combine

    \ overload — method called on a class actor
    T = (x Integer) -> *{
      @put = (n Integer) -> v: n
      @put << (s Text) -> v: 0
    }

    @viaInteger = {
      t = T(1)
      :v Integer = t.put(5)
      return :v
    }

    @viaText = {
      t = T(1)
      :v Integer = t.put("a")
      return :v
    }

    \ overload — handler a file calls on itself
    @put = (n Integer) -> v: n
    @put << (s Text) -> v: 0

    @viaInteger14 = {
      :v Integer = @put(5)
      return :v
    }

    @viaText14 = {
      :v Integer = @put("a")
      return :v
    }
  `;

  // ── Runtime: << appends (tried after existing clauses) ──────────────────────

  it('overload — << append — runtime — 1-arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { calc: 10 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 10 }, to: 'c' } },
    );
  });

  it('overload — << append — runtime — 2-arg matches second clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { calc: [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('overload — << append — runtime — 3-arg matches third clause', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { calc: [1, 2, 3] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  // ── Runtime: lineal form overloads ──────────────────────────────────────────

  it('overload — lineal form — runtime — 1-arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~add': 5 }, ty: 'Integer' }, fr: 't' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 't' } },
    );
  });

  it('overload — lineal form — runtime — 2-arg matches appended clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', test: { op: { '~add': [3, 7] }, ty: ['Integer', 'Integer'] }, fr: 't' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 10 }, to: 't' } },
    );
  });

  // ── Runtime: lambda overloads ───────────────────────────────────────────────

  it('overload — lambda — runtime — lambda << — single and double args dispatch correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLambdaAppend', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 17 }, to: 'c' } },
    );
  });

  // ── Runtime: mixed delimited and lineal ─────────────────────────────────────

  it('overload — mixed forms — runtime — text arg matches first clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: { msg: 'hi' } }, 'ty': { msg: 'Text' }, fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } },
    );
  });

  it('overload — mixed forms — runtime — integer arg matches appended clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { echo: { msg: 42 } }, 'ty': { msg: 'Integer' }, fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'number' }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — 1-arg dispatches correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { calc5: 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — 2-arg dispatches correctly', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { calc5: [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('Function() — empty overload — runtime — 3-arg dispatches correctly', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { calc5: [1, 2, 3] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  it('Function() — empty overload called with no clauses — calling empty overload is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { noop: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { 'noop': 'unhandled' }, to: 'c' } },
    );
  });

  it('Function() — lambda empty overload — runtime — all-<< lambda dispatches correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testAllAppend', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 17 }, to: 'c' } },
    );
  });

  it("Function() — lambda empty overload — its call as the reply is tagged as the clause's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { localEmpty: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 5, to: 'c' } },
    );
  });

  it("() — lambda empty overload — its call as the reply is tagged as the clause's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { localParens: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 5, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional args
  //
  // Multiple handlers with the same name, different param shapes.
  // Dispatch: first match wins, most specific first.
  // Optional args: if a missing arg can be supplied by a default, the match succeeds.
  // ═══════════════════════════════════════════════════════════════════════════════
  
  // ── Basic arity overloading (no defaults) ───────────────────────────────────

  it('overload — arity dispatch — 1-arg dispatches to unary handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { calc8: 10 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 10 }, to: 'c' } },
    );
  });

  it('overload — arity dispatch — 2-arg dispatches to binary handler', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { calc8: [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });

  it('overload — arity dispatch — 3-arg dispatches to ternary handler', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { calc8: [1, 2, 3] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  // ── Overloading with optional positional args ───────────────────────────────

  it('overload — optional positional args fill gaps — 1-arg matches first handler via default b=0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { add: 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 5 }, to: 'c' } },
    );
  });

  it('overload — optional positional args fill gaps — 2-arg matches first handler (both provided)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { add: [3, 7] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 10 }, to: 'c' } },
    );
  });

  it('overload — optional positional args fill gaps — 3-arg matches second handler (no defaults needed)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { add: [1, 2, 3] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } },
    );
  });

  // ── Overloading with optional named args ────────────────────────────────────

  it('overload — optional named args — name-only matches first handler, greeting defaults', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { greet: { name: 'world' } }, 'ty': { name: 'Text' }, fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } },
    );
  });

  it('overload — optional named args — name + greeting matches first handler', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { greet: { name: 'world', greeting: 'hey' } }, 'ty': { name: 'Text', greeting: 'Text' }, fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hey world' }, to: 'c' } },
    );
  });

  it('overload — optional named args — all three named args matches second handler', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { greet: { name: 'world', greeting: 'hey', punctuation: '!' } }, 'ty': { name: 'Text', greeting: 'Text', punctuation: 'Text' }, fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hey world!' }, to: 'c' } },
    );
  });

  // ── Lambda with optional args ───────────────────────────────────────────────

  it('overload — lambda with optional args — lambda — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testBothProvided', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 8 }, to: 'c' } },
    );
  });

  it('overload — lambda with optional args — lambda — optional arg uses default', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testDefaultUsed', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 13 }, to: 'c' } },
    );
  });

  it('overload — lambda with optional args — lambda — named args both provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testNamedDefault', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
    );
  });

  it('overload — lambda with optional args — lambda — named optional uses default', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'testNamedDefaultOmitted', fr: 'c' } },
      { output: { id: '4', 'ty': { result: 'Integer' }, re: { result: 100 }, to: 'c' } },
    );
  });

  // ── Private function overloading with defaults ──────────────────────────────

  it('overload — private lineal functions with defaults — private fn — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~combine': [5, 2] }, ty: ['Integer', 'Integer'] }, fr: 't' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 't' } },
    );
  });

  it('overload — private lineal functions with defaults — private fn — optional arg uses default', async () => {
    await expectBehavior(script,
      { input: { id: '2', test: { op: { '~combine': 5 }, ty: 'Integer' }, fr: 't' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 1005 }, to: 't' } },
    );
  });

  it('overload — method called on a class actor — the first clause takes its own argument type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaInteger', fr: 'c' } },
      { output: { id: '1', 'ty': { v: 'Integer' }, re: { v: 5 }, to: 'c' } },
    );
  });

  it('overload — method called on a class actor — the appended clause takes its own argument type', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'viaText', fr: 'c' } },
      { output: { id: '2', 'ty': { v: 'Integer' }, re: { v: 0 }, to: 'c' } },
    );
  });

  it('overload — method called on a class actor — an argument no clause takes is rejected', () => {
    expect(() => compileSource(script.replace('t.put("a")', 't.put(true)')))
      .toThrow(/'T.put\(\)' positional arg 1: 'Boolean' is not assignable/);
  });

  it('overload — handler a file calls on itself — the first clause takes its own argument type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaInteger14', fr: 'c' } },
      { output: { id: '1', 'ty': { v: 'Integer' }, re: { v: 5 }, to: 'c' } },
    );
  });

  it('overload — handler a file calls on itself — the appended clause takes its own argument type', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'viaText14', fr: 'c' } },
      { output: { id: '2', 'ty': { v: 'Integer' }, re: { v: 0 }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Function() — empty overload initialization
//
// Function() creates an empty overload with zero clauses.
// All clauses are added via <<.
// Calling an empty overload is unhandled.
// ═══════════════════════════════════════════════════════════════════════════════

describe("overload — a class's protected function, by type — runtime", () => {
  const script = `
    @T = () -> *{
      p = (x Integer) -> 1
      p << (x Text) -> 2
      @byInteger = { y Integer = p(5); return y }
      @byText = { y Integer = p("t"); return y }
    }
  `;

  it('each call takes the clause its arg fits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':T', fr: 'c' } },
      { output: { id: '1', re: '#<:T:1>', ty: ':T', to: 'c', fr: ':T' } },
      { input: { id: '2', op: 'byInteger', to: ':T:1', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c', fr: ':T:1' } },
      { input: { id: '3', op: 'byText', to: ':T:1', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c', fr: ':T:1' } },
    );
  });
});

describe('Function() — empty overload — compilation', () => {
  it('Function() compiles', () => {
    expect(() => compileSource(`
      fn = Function()
      fn << (a Integer) -> a
      @test = { result Integer = fn(5); return :result }
    `)).not.toThrow();
  });

  it('Function() with only << clauses compiles', () => {
    expect(() => compileSource(`
      @calc = Function()
      @calc << (a Integer) -> result: a
      @calc << (a Integer, b Integer) -> result: (a + b)
    `)).not.toThrow();
  });

  it('bare Function() with no clauses compiles', () => {
    expect(() => compileSource(`
      fn = Function()
      @test = () -> 1
    `)).not.toThrow();
  });
});