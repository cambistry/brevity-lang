import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Higher-order function forms
// ═══════════════════════════════════════════════════════════════════════════════

describe('higher-order functions', () => {
  const script = String.raw`
    \ helpers

    double = (
      n Integer
    ) -->
      return (n * 2)
    end double

    triple = (
      n Integer
    ) -->
      return (n * 3)
    end triple

    constant = (
      n Integer
    ) -->
      fn = { n }
      return &fn
    end constant

    \ public functions

    @literalPos = () -->
      apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
      result Integer = apply(5, (x Integer) ->  x * 2)
      return :result
    end @literalPos

    @literalNamed = () -->
      compute = (n: Integer, transform: (Integer) -> (Integer)) -> { r Integer = transform(n) }
      result Integer = compute(n: 3, transform: (x Integer) ->  x + 7)
      return :result
    end @literalNamed

    @fnRef = () -->
      apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
      result Integer = apply(5, &double)
      return :result
    end @fnRef

    @fnTypedLocal = () -->
      fn Function = (x Integer) ->  x + 1
      r Integer = fn(9)
      return :r
    end @fnTypedLocal

    @fnVarRef = () -->
      dbl = (x Integer) ->  x * 2
      apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
      result Integer = apply(5, &dbl)
      return :result
    end @fnVarRef

    @forwardRef = () -->
      apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
      result Integer = apply(5, &triple)
      return :result
    end @forwardRef

    @returnFn = () -->
      getConst = constant(42)
      result Integer = getConst()
      return :result
    end @returnFn

    @returnFnLambda = () -->
      factory = (n Integer) -> {
        inner = { n as Integer }
        &inner
      }
      getConst = factory(42)
      result Integer = getConst()
      return :result
    end @returnFnLambda
  `;

  it('function literal as positional arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'literalPos', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('function literal as named arg', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'literalNamed', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('&function reference as arg', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'fnRef', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('Function-typed local variable', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'fnTypedLocal', from: 'c' } },
      { output: { id: '4', 'ty': [{ r: 'Integer' }], re: [{ r: 10 }], to: 'c' } },
    );
  });

  it('&fnVar passes a local function variable by reference', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'fnVarRef', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('forward &function reference', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'forwardRef', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 15 }], to: 'c' } },
    );
  });

  it('function returning a function (lineal)', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'returnFn', from: 'c' } },
      { output: { id: '7', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('lambda returning a function', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'returnFnLambda', from: 'c' } },
      { output: { id: '8', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors — & enforcement
// ═══════════════════════════════════════════════════════════════════════════════

describe('higher-order functions — & enforcement', () => {
  it('bare function name in typed function slot throws', () => {
    expect(() => compileSource(`
      @go = () -->
        apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
        double = (x Integer) ->  x * 2
        result Integer = apply(5, double)
        return :result
      end @go
    `)).toThrow(/use &double/);
  });

  it('bare function name in Function-typed slot throws', () => {
    expect(() => compileSource(`
      transform = (
        n Integer
        f Function
      ) -->
        return f(n) as Integer
      end transform

      @go = () -->
        double = (x Integer) ->  x * 2
        result Integer = transform(5, double)
        return :result
      end @go
    `)).toThrow(/use &double/);
  });

  // Parens are optional on a zero-arity call, so a bare name is a call and the
  // function itself is always `&f` (notes/zero-arity-calls-2026-11-06.md).
  it('`f as Function` is an error naming `&f`', () => {
    expect(() => compileSource(`
      @go = {
        f = (x Integer) -> x + 1
        g = f as Function
        return r: g(1)
      }
    `)).toThrow(/'f as Function' — the function itself is '&f'/);
  });

  it("the file's function `as Function` is an error naming `&top`", () => {
    expect(() => compileSource(`
      top = (x Integer) -> x + 1
      @go = {
        g = top as Function
        return r: g(1)
      }
    `)).toThrow(/'top as Function' — the function itself is '&top'/);
  });

  it('a bare name of a function with params is an error, not an alias', () => {
    expect(() => compileSource(`
      @go = {
        f = (x Integer) -> x + 1
        g = f
        return r: g(1)
      }
    `)).toThrow(/'f' takes arguments — call it 'f\(…\)', or use &f/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// A call to a function value is one value, however the function got its name
// ═══════════════════════════════════════════════════════════════════════════════

describe('calling a function value', () => {
  const script = `
    top = (x Integer) -> x + 1

    calls *Integer = 0

    bump! = (x Integer) -> {
      calls <- calls + 1
      return x
    }

    @direct = {
      f = (x Integer) -> x + 1
      return r: f(1)
    }

    @reference = {
      f = (x Integer) -> x + 1
      g = &f
      return r: g(1)
    }

    @typedLocal = {
      g Function = (x Integer) -> x + 1
      return r: g(1)
    }

    @fileFunction = {
      return r: top(1)
    }

    @fileFunctionReference = {
      g = &top
      return r: g(1)
    }

    @param = {
      h = (k (Integer) -> (Integer)) -> { return r: k(1) }
      :r = h(&top)
      return :r
    }

    @blockBody = {
      f = (x Integer) -> { x + 1 }
      return r: f(1)
    }

    @bindingBody = {
      f = (x Integer) -> { y = x + 1 }
      return r: f(1)
    }

    @noArgs = {
      f = { 7 }
      g = &f
      return r: g()
    }

    @captures = {
      n Integer = 5
      f = (x Integer) -> x + n
      return r: f(1)
    }

    @text = {
      f = (x Integer) -> "n"
      g = &f
      return r: g(1)
    }

    @positional = {
      f = (x Integer) -> x + 1
      g = &f
      return g(1)
    }

    @positionalAndNamed = {
      f = (x Integer) -> x + 1
      g = &f
      return g(1), r: g(2)
    }

    @twoNamed = {
      f = (x Integer) -> x + 1
      g = &f
      return a: g(1), b: g(2)
    }

    @tail = {
      f = (x Integer) -> x + 1
      g = &f
      g(1)
    }

    @nested = {
      f = (x Integer) -> x + 1
      g = &f
      return r: g(g(1))
    }

    @inList = {
      f = (x Integer) -> x + 1
      g = &f
      return r: [g(1), g(2)]
    }

    @inListDirect = {
      f = (x Integer) -> x + 1
      return r: [f(1), f(2)]
    }

    @interpolated = {
      f = (x Integer) -> x + 1
      g = &f
      return r: "v#{g(1)}"
    }

    @inArithmetic = {
      f = (x Integer) -> x + 1
      g = &f
      v Integer = g(1) + 10
      return r: v
    }

    @inCondition = {
      f = (x Integer) -> x + 1
      g = &f
      v Integer = if g(1) > 1 { 5 } else { 6 }
      return r: v
    }

    @oneCall! = {
      g = &bump!
      return r: g(1)
    }

  `;

  it('called directly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', from: 'c' } },
      { output: { id: '1', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('through a reference', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'reference', from: 'c' } },
      { output: { id: '4', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('held in a Function-typed local', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'typedLocal', from: 'c' } },
      { output: { id: '5', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it("the file's function, called directly", async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'fileFunction', from: 'c' } },
      { output: { id: '6', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it("the file's function, through a reference", async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'fileFunctionReference', from: 'c' } },
      { output: { id: '8', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('passed as a param', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'param', from: 'c' } },
      { output: { id: '9', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('with a block body', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'blockBody', from: 'c' } },
      { output: { id: '10', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('with a body ending in a binding', async () => {
    await expectBehavior(script,
      { input: { id: '12', op: 'bindingBody', from: 'c' } },
      { output: { id: '12', re: [{ r: 2 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('with no args', async () => {
    await expectBehavior(script,
      { input: { id: '13', op: 'noArgs', from: 'c' } },
      { output: { id: '13', re: [{ r: 7 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('capturing a local', async () => {
    await expectBehavior(script,
      { input: { id: '14', op: 'captures', from: 'c' } },
      { output: { id: '14', re: [{ r: 6 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('returning Text', async () => {
    await expectBehavior(script,
      { input: { id: '16', op: 'text', from: 'c' } },
      { output: { id: '16', re: [{ r: 'n' }], ty: [{ r: 'Text' }], to: 'c' } },
    );
  });

  it('as a positional return', async () => {
    await expectBehavior(script,
      { input: { id: '17', op: 'positional', from: 'c' } },
      { output: { id: '17', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('as positional and named returns together', async () => {
    await expectBehavior(script,
      { input: { id: '18', op: 'positionalAndNamed', from: 'c' } },
      { output: { id: '18', re: [2, { r: 3 }], ty: ['Integer', { r: 'Integer' }], to: 'c' } },
    );
  });

  it('as two named returns', async () => {
    await expectBehavior(script,
      { input: { id: '19', op: 'twoNamed', from: 'c' } },
      { output: { id: '19', re: [{ a: 2, b: 3 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });

  it('as the tail', async () => {
    await expectBehavior(script,
      { input: { id: '20', op: 'tail', from: 'c' } },
      { output: { id: '20', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('as its own argument', async () => {
    await expectBehavior(script,
      { input: { id: '21', op: 'nested', from: 'c' } },
      { output: { id: '21', re: [{ r: 3 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('in a list', async () => {
    await expectBehavior(script,
      { input: { id: '22', op: 'inList', from: 'c' } },
      { output: { id: '22', re: [{ r: [2, 3] }], ty: [{ r: ['%t', 'List', ['Integer']] }], to: 'c' } },
    );
  });

  it('in a list, called directly', async () => {
    await expectBehavior(script,
      { input: { id: '23', op: 'inListDirect', from: 'c' } },
      { output: { id: '23', re: [{ r: [2, 3] }], ty: [{ r: ['%t', 'List', ['Integer']] }], to: 'c' } },
    );
  });

  it('in an interpolated string', async () => {
    await expectBehavior(script,
      { input: { id: '24', op: 'interpolated', from: 'c' } },
      { output: { id: '24', 'ty': [{ r: 'Text' }], re: [{ r: 'v2' }], to: 'c' } },
    );
  });

  it('in arithmetic', async () => {
    await expectBehavior(script,
      { input: { id: '25', op: 'inArithmetic', from: 'c' } },
      { output: { id: '25', 'ty': [{ r: 'Integer' }], re: [{ r: 12 }], to: 'c' } },
    );
  });

  it('in a condition', async () => {
    await expectBehavior(script,
      { input: { id: '26', op: 'inCondition', from: 'c' } },
      { output: { id: '26', 'ty': [{ r: 'Integer' }], re: [{ r: 5 }], to: 'c' } },
    );
  });

  it('runs once for a named return', async () => {
    await expectBehavior(script,
      { input: { id: '27', op: 'oneCall!', from: 'c' } },
      { output: { id: '27', re: [{ r: 1 }], ty: [{ r: 'Integer' }], to: 'c' } },
      { input: { id: '28', test: { get: '~calls' }, from: 't' } },
      { output: { id: '28', 'ty': ['Integer'], re: [1], to: 't' } },
    );
  });

});

describe('calling a function value — one slot, one value', () => {
  it('a function replying two values, called for one, is refused', () => {
    expect(() => compileSource(`
      @twoValues = {
        f = (x Integer) -> { return x, x }
        g = &f
        return r: g(1)
      }
    `)).toThrow("'g()' replies Integer, Integer, and this takes one value");
  });

  it('a function replying a name, called for one value, is refused', () => {
    expect(() => compileSource(`
      @namedValue = {
        f = (x Integer) -> { return v: x }
        g = &f
        return r: g(1)
      }
    `)).toThrow("'g()' replies v: Integer, and this takes one value");
  });
});
