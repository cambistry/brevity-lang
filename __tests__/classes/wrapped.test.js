import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Wrapped child constructor — * syntax for actor references
//
// Forms:
//   T = (inner *) -> *{ body }        positional actor ref
//   T = (inner*) -> *{ body }         sugared (star attached to ident)
//   T = (name: *) -> *{ body }        keyed actor ref
//   T = (name: alias *) -> *{ body }  keyed with internal alias
// ═══════════════════════════════════════════════════════════════════════════════

describe('wrapped child — positional * syntax — compilation', () => {
  it('positional actor ref with spaced star compiles', () => {
    expect(() => compileSource(`
      Inner = () -> *{
        @double = (n: Integer) -> result: (n * 2)
      }

      Wrapper = (inner *) -> *{
        @quadruple = (n: Integer) -> {
          :result Integer = inner.double(n: n)
          return result: (result * 2)
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('positional actor ref with attached star compiles', () => {
    expect(() => compileSource(`
      Inner = () -> *{
        @double = (n: Integer) -> result: (n * 2)
      }

      Wrapper = (inner*) -> *{
        @quadruple = (n: Integer) -> {
          :result Integer = inner.double(n: n)
          return result: (result * 2)
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('multiple positional actor refs compile', () => {
    expect(() => compileSource(`
      Adder = () -> *{
        @add = (a: Integer, b: Integer) -> sum: (a + b)
      }

      Multiplier = () -> *{
        @mul = (a: Integer, b: Integer) -> product: (a * b)
      }

      Calculator = (adder *, multiplier *) -> *{
        @compute = (a: Integer, b: Integer) -> {
          :sum Integer = adder.add(a: a, b: b)
          :product Integer = multiplier.mul(a: a, b: b)
          return :sum, :product
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('wrapped child — keyed * syntax — compilation', () => {
  it('keyed actor ref compiles', () => {
    expect(() => compileSource(`
      Inner = () -> *{
        @double = (n: Integer) -> result: (n * 2)
      }

      Wrapper = (inner: *) -> *{
        @quadruple = (n: Integer) -> {
          :result Integer = inner.double(n: n)
          return result: (result * 2)
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('keyed actor ref with alias compiles', () => {
    expect(() => compileSource(`
      Inner = () -> *{
        @double = (n: Integer) -> result: (n * 2)
      }

      Wrapper = (child: inner *) -> *{
        @quadruple = (n: Integer) -> {
          :result Integer = inner.double(n: n)
          return result: (result * 2)
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('keyed actor ref with sugared alias compiles', () => {
    expect(() => compileSource(`
      Inner = () -> *{
        @double = (n: Integer) -> result: (n * 2)
      }

      Wrapper = (child: inner *) -> *{
        @quadruple = (n: Integer) -> {
          :result Integer = inner.double(n: n)
          return result: (result * 2)
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Wrapped child — runtime delegation with * syntax
// ═══════════════════════════════════════════════════════════════════════════════

describe('wrapped child — runtime with *', () => {
  const script = `
    Inner = () -> *{
      @double = (n: Integer) -> result: (n * 2)
    }

    WrapperPos = (inner *) -> *{
      @quadruple = (n: Integer) -> {
        :result Integer = inner.double(n: n)
        return result: (result * 2)
      }
    }

    WrapperAttached = (inner*) -> *{
      @quadruple = (n: Integer) -> {
        :result Integer = inner.double(n: n)
        return result: (result * 2)
      }
    }

    WrapperKeyed = (inner: *) -> *{
      @quadruple = (n: Integer) -> {
        :result Integer = inner.double(n: n)
        return result: (result * 2)
      }
    }

    WrapperAlias = (child: inner *) -> *{
      @quadruple = (n: Integer) -> {
        :result Integer = inner.double(n: n)
        return result: (result * 2)
      }
    }

    WrapperSugared = (child: inner *) -> *{
      @quadruple = (n: Integer) -> {
        :result Integer = inner.double(n: n)
        return result: (result * 2)
      }
    }

    Cached = (doubler *) -> *{
      @compute = (n: Integer) -> {
        :result Integer = doubler.double(n: n)
        return result: (result + 1)
      }
    }

    @testPos = () -->
      i = Inner()
      w = WrapperPos(i)
      :result Integer = w.quadruple(n: 5)
      return :result
    end @testPos

    @testAttached = () -->
      i = Inner()
      w = WrapperAttached(i)
      :result Integer = w.quadruple(n: 5)
      return :result
    end @testAttached

    @testKeyed = () -->
      i = Inner()
      w = WrapperKeyed(inner: i)
      :result Integer = w.quadruple(n: 5)
      return :result
    end @testKeyed

    @testAlias = () -->
      i = Inner()
      w = WrapperAlias(child: i)
      :result Integer = w.quadruple(n: 5)
      return :result
    end @testAlias

    @testSugared = () -->
      i = Inner()
      w = WrapperSugared(child: i)
      :result Integer = w.quadruple(n: 5)
      return :result
    end @testSugared

    @testCached = () -->
      d = Inner()
      c = Cached(d)
      :result Integer = c.compute(n: 7)
      return :result
    end @testCached
  `;

  it('positional * delegates to child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testPos', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });

  it('attached star* delegates to child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testAttached', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });

  it('keyed * delegates to child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testKeyed', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });

  it('keyed alias * delegates via alias', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testAlias', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });

  it('keyed sugared alias* delegates via alias', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testSugared', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });

  it('wrapper with state delegates and transforms', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testCached', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Wrapped child — child still independently addressable
// ═══════════════════════════════════════════════════════════════════════════════

describe('wrapped child — independence', () => {
  const script = `
    Inner = () -> *{
      @value = () -> result: 42
    }

    Wrapper = (inner *) -> *{
      @get = {
        :result Integer = inner.value()
        return result: (result + 1)
      }
    }

    @testDirectChild = () -->
      i = Inner()
      w = Wrapper(i)
      :result Integer = i.value()
      return :result
    end @testDirectChild

    @testViaWrapper = () -->
      i = Inner()
      w = Wrapper(i)
      :result Integer = w.get()
      return :result
    end @testViaWrapper
  `;

  it('child is still callable directly after being wrapped', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testDirectChild', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('wrapper produces different result than direct child call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testViaWrapper', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 43 }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Validation — * params are generic, validated at construction site
//
// The wrapping class's definition compiles fine (it's a generic).
// The error surfaces when you construct it with an actor that lacks
// the methods the wrapper calls on the * param.
// ═══════════════════════════════════════════════════════════════════════════════

describe('wrapped child — definition always compiles (generic)', () => {
  it('wrapper calling nonexistent method on * param compiles alone', () => {
    expect(() => compileSource(`
      Wrapper = (inner *) -> *{
        @try = {
          :result Integer = inner.no_such_method()
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('keyed * calling nonexistent method compiles alone', () => {
    expect(() => compileSource(`
      Wrapper = (name: *) -> *{
        @try = {
          :result Integer = name.no_such_method()
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('alias * calling nonexistent method compiles alone', () => {
    expect(() => compileSource(`
      Wrapper = (name: s *) -> *{
        @try = {
          :result Integer = s.no_such_method()
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('sugared alias* calling nonexistent method compiles alone', () => {
    expect(() => compileSource(`
      Wrapper = (name: s *) -> *{
        @try = {
          :result Integer = s.no_such_method()
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('wrapped child — construction fails when method missing', () => {
  it('positional * — missing method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner *) -> *{
        @try = {
          :result Integer = inner.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('attached star* — missing method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner*) -> *{
        @try = {
          :result Integer = inner.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed * — missing method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (name: *) -> *{
        @try = {
          :result Integer = name.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(name: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed alias * — missing method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed sugared alias* — missing method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('multiple missing methods reported', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner *) -> *{
        @try = {
          :x Integer = inner.foo()
          :y Integer = inner.bar()
          return result: (x + y)
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/foo|bar/);
  });

  it('some methods present, one missing — still fails', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
        @other = () -> result: 2
      }

      B = (inner *) -> *{
        @try = {
          :x Integer = inner.meth()
          :y Integer = inner.missing()
          return result: (x + y)
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/missing/);
  });
});

describe('wrapped child — construction succeeds when methods match', () => {
  it('positional * — method exists', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner *) -> *{
        @try = {
          :result Integer = inner.meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('keyed * — method exists', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (name: *) -> *{
        @try = {
          :result Integer = name.meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(name: a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('alias * — method exists', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('sugared alias* — method exists', () => {
    expect(() => compileSource(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('multiple methods all present', () => {
    expect(() => compileSource(`
      A = () -> *{
        @foo = () -> result: 1
        @bar = () -> result: 2
      }

      B = (inner *) -> *{
        @try = {
          :x Integer = inner.foo()
          :y Integer = inner.bar()
          return result: (x + y)
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Validation — argument type checking at construction site
//
// When B calls inner.add(y: "ten") and A's @add expects (y: Integer) -> ,
// the error surfaces at b = B(a), not at B's definition.
// ═══════════════════════════════════════════════════════════════════════════════

describe('wrapped child — arg type mismatch at construction', () => {
  it('string literal passed where Integer expected', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('integer literal passed where Text expected', () => {
    expect(() => compileSource(`
      A = () -> *{
        @greet = (name: Text) -> result: name
      }

      B = (inner *) -> *{
        @do = {
          :result Text = inner.greet(name: 42)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('boolean literal passed where Integer expected', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.add(y: true)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('typed variable with wrong type', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = (s: Text) -> {
          :result Integer = inner.add(y: s)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('multiple args — one mismatched', () => {
    expect(() => compileSource(`
      A = () -> *{
        @calc = (x: Integer, y: Integer) -> result: (x + y)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.calc(x: 1, y: "two")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('keyed * — type mismatch', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (child: *) -> *{
        @do = {
          :result Integer = child.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('alias * — type mismatch', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (child: s *) -> *{
        @do = {
          :result Integer = s.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });
});

describe('wrapped child — arg types match at construction', () => {
  it('correct literal types pass', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.add(y: 10)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('typed variable with correct type passes', () => {
    expect(() => compileSource(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = (n: Integer) -> {
          :result Integer = inner.add(y: n)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('multiple args all correct types pass', () => {
    expect(() => compileSource(`
      A = () -> *{
        @calc = (x: Integer, y: Integer) -> result: (x + y)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.calc(x: 1, y: 2)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('no-arg method passes', () => {
    expect(() => compileSource(`
      A = () -> *{
        @value = () -> result: 42
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.value()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Inline service constraint — *(inner { @method (Type) -> (Type) })
//
// The constraint is declared in the constructor header. It replaces *
// with an explicit interface the ref param must satisfy.
// ═══════════════════════════════════════════════════════════════════════════════

describe('inline constraint — compilation', () => {
  it('basic inline constraint compiles', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: key
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -> "x"
    `)).not.toThrow();
  });

  it('multi-method inline constraint compiles', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: key
        @set = (key: Text, val: Text) -> ok: 1
      }

      B = (inner { @get (key: Text) -> (result: Text), @set (key: Text, val: Text) -> (ok: Integer) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -> "x"
    `)).not.toThrow();
  });

  it('constraint without * — inner is implicitly a ref', () => {
    expect(() => compileSource(`
      A = () -> *{
        @value = () -> result: 42
      }

      B = (inner { @value () -> (result: Integer) }) -> *{
        @do = {
          :result Integer = inner.value()
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('inline constraint — construction fails when constraint not met', () => {
  it('method missing from passed actor', () => {
    expect(() => compileSource(`
      A = () -> *{
        @other = () -> result: 1
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@get/);
  });

  it('param type mismatch in constraint', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Integer) -> result: 1
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('return type mismatch in constraint', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: 1 as Integer
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('one of multiple methods missing', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: key
      }

      B = (inner { @get (key: Text) -> (result: Text), @set (key: Text, val: Text) -> (ok: Integer) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@set/);
  });
});

describe('inline constraint — construction succeeds when constraint met', () => {
  it('all methods and types match', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: key
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).not.toThrow();
  });

  it('actor has more methods than constraint requires', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (key: Text) -> result: key
        @set = (key: Text, val: Text) -> ok: 1
        @delete = (key: Text) -> ok: 1
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Shared fixture for inline constraint + service coercion runtime tests
// ═══════════════════════════════════════════════════════════════════════════════

const constraintRuntimeScript = `
  Inner = () -> *{
    @double = (n: Integer) -> result: (n * 2)
    @handle = (x: Integer) -> result: (x + 100)
    @fetch = (id: Integer) -> result: (id * 10)
    @query = (q: Text) -> result: q
  }

  WrapperMultiLine = (inner {
    @fetch (id: Integer) -> (result: Integer)
    @query (q: Text) -> (result: Text)
  }) -> *{
    @do = (id: Integer) -> {
      :result Integer = inner.fetch(id: id)
      return :result
    }
  }

  WrapperInline = (inner { @double (n: Integer) -> (result: Integer) }) -> *{
    @quadruple = (n: Integer) -> {
      :result Integer = inner.double(n: n)
      return result: (result * 2)
    }
  }

  WrapperCast = (inner *) -> *{
    d = inner as { @double (n: Integer) -> (result: Integer) }
    @compute = (n: Integer) -> {
      :result Integer = d.double(n: n)
      return result: (result + 1)
    }
  }

  WrapperNarrow = (inner *) -> *{
    narrow = inner as { @handle (x: Integer) -> (result: Integer) }
    @go = (n: Integer) -> {
      :result Integer = narrow.handle(x: n)
      return :result
    }
  }

  @testMultiLine = () -->
    i = Inner()
    w = WrapperMultiLine(i)
    :result Integer = w.do(id: 3)
    return :result
  end @testMultiLine

  @testInlineConstraint = () -->
    i = Inner()
    w = WrapperInline(i)
    :result Integer = w.quadruple(n: 5)
    return :result
  end @testInlineConstraint

  @testCastDelegate = () -->
    i = Inner()
    w = WrapperCast(i)
    :result Integer = w.compute(n: 5)
    return :result
  end @testCastDelegate

  @testCastNarrow = () -->
    i = Inner()
    w = WrapperNarrow(i)
    :result Integer = w.go(n: 5)
    return :result
  end @testCastNarrow
`;

describe('inline constraint — multi-line form', () => {
  it('multi-line constraint compiles', () => {
    expect(() => compileSource(`
      A = () -> *{
        @fetch = (id: Integer) -> result: 1
        @query = (q: Text) -> result: q
      }

      B = (inner {
        @fetch (id: Integer) -> (result: Integer)
        @query (q: Text) -> (result: Text)
      }) -> *{
        @do = (q: Text) -> {
          :result Text = inner.query(q: q)
          return :result
        }
      }

      @test = () -> "x"
    `)).not.toThrow();
  });

  it('multi-line constraint delegates at runtime', async () => {
    await expectBehavior(constraintRuntimeScript,
      { input: { id: '1', op: 'testMultiLine', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 30 }, to: 'c' } },
    );
  });

  it('multi-line constraint validates at construction', () => {
    expect(() => compileSource(`
      A = () -> *{
        @fetch = (id: Integer) -> result: 1
      }

      B = (inner {
        @fetch (id: Integer) -> (result: Integer)
        @query (q: Text) -> (result: Text)
      }) -> *{
        @do = (q: Text) -> {
          :result Text = inner.query(q: q)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@query/);
  });
});

describe('inline constraint — runtime', () => {
  it('delegates through constrained ref', async () => {
    await expectBehavior(constraintRuntimeScript,
      { input: { id: '1', op: 'testInlineConstraint', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 20 }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Service coercion — cast = inner as { @method (Type) -> (Type) }
//
// The `as` cast creates a compile-time constrained alias for a * ref param.
// Calls through the cast bypass construction-time structural checks —
// the developer takes responsibility for runtime behavior.
// ═══════════════════════════════════════════════════════════════════════════════

describe('service coercion — compilation', () => {
  it('basic as-cast in constructor block compiles', () => {
    expect(() => compileSource(`
      A = () -> *{
        @do = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        cast = inner as { @do (x: Integer) -> (result: Integer) }
        @action = (x: Integer) -> {
          :result Integer = cast.do(x: x)
          return :result
        }
      }

      @test = () -> 1
    `)).not.toThrow();
  });

  it('cast bypasses construction check — actor lacks method', () => {
    expect(() => compileSource(`
      A = () -> *{
        @other = () -> result: 1
      }

      B = (inner *) -> *{
        cast = inner as { @do (x: Integer) -> (result: Integer) }
        @action = (x: Integer) -> {
          :result Integer = cast.do(x: x)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('direct call on inner without cast still validates', () => {
    expect(() => compileSource(`
      A = () -> *{
        @other = () -> result: 1
      }

      B = (inner *) -> *{
        cast = inner as { @do (x: Integer) -> (result: Integer) }
        @action = (x: Integer) -> {
          :result Integer = inner.missing(x: x)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/missing/);
  });

  it('cast constraint rejects wrong arg type', () => {
    expect(() => compileSource(`
      A = () -> *{
        @handle = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        narrow = inner as { @handle (x: Integer) -> (result: Integer) }
        @go = {
          :result Integer = narrow.handle(x: "hello")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('cast constraint rejects wrong arg type from typed variable', () => {
    expect(() => compileSource(`
      A = () -> *{
        @handle = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        narrow = inner as { @handle (x: Integer) -> (result: Integer) }
        @go = (s: Text) -> {
          :result Integer = narrow.handle(x: s)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('cast constraint allows correct arg type', () => {
    expect(() => compileSource(`
      A = () -> *{
        @handle = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        narrow = inner as { @handle (x: Integer) -> (result: Integer) }
        @go = (n: Integer) -> {
          :result Integer = narrow.handle(x: n)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).not.toThrow();
  });

  it('multi-method cast compiles', () => {
    expect(() => compileSource(`
      A = () -> *{
        @get = (k: Text) -> result: k
        @set = (k: Text, v: Text) -> ok: 1
      }

      B = (inner *) -> *{
        store = inner as {
          @get (k: Text) -> (result: Text)
          @set (k: Text, v: Text) -> (ok: Integer)
        }
        @fetch = (k: Text) -> {
          :result Text = store.get(k: k)
          return :result
        }
      }

      @test = () -> "x"
    `)).not.toThrow();
  });
});

describe('service coercion — runtime', () => {
  it('cast delegates to actual actor at runtime', async () => {
    await expectBehavior(constraintRuntimeScript,
      { input: { id: '1', op: 'testCastDelegate', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 11 }, to: 'c' } },
    );
  });

  it('cast narrows wider type — correct arg type passes', async () => {
    await expectBehavior(constraintRuntimeScript,
      { input: { id: '1', op: 'testCastNarrow', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 105 }, to: 'c' } },
    );
  });

  it('cast bypasses construction check — compiles despite missing method', () => {
    // A has @value, not @do. The cast says inner has @do.
    // Without the cast, B(a) would fail validation (missing @do).
    // With the cast, it compiles — the developer takes responsibility for runtime.
    expect(() => compileSource(`
      A = () -> *{
        @value = () -> result: 99
      }

      B = (inner *) -> *{
        cast = inner as { @do (x: Integer) -> (result: Integer) }
        @action = (x: Integer) -> {
          :result Integer = cast.do(x: x)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        :result Integer = b.action(x: 1)
        return :result
      end @test
    `)).not.toThrow();
  });
});
