import { expectBehavior, compileSource } from '../helpers.js';

describe('void return — runtime', () => {
  const script = String.raw`
    \ void return — public functions, empty body {}
    \ delimited inline

    @inlineEmpty = () -> { }

    \ lineal, empty body

    @linealHeaderEmpty = () -->
    end @linealHeaderEmpty

    \ void return — public functions, () as tail value
    \ delimited body, implicit () tail

    @delimImplicit = () -> { () }

    \ delimited body, explicit return ()

    @delimExplicit = () -> { return () }

    \ delimited body, explicit return () (again: once the no-space ->() form)

    @delimTight = () -> { return () }

    \ single-line inline -> ()

    @inlineArrow = () -> ()

    \ lineal body, implicit () tail

    @linealImplicit = () -->
      ()
    end @linealImplicit

    \ lineal body, explicit return ()

    @linealExplicit = () -->
      return ()
    end @linealExplicit

    \ lineal body, explicit return () (again: once the tight ->() form)

    @linealTight = () -->
      return ()
    end @linealTight

    \ void return — private functions, empty body {}
    @callEmptyLambda = () -->
      fn = () -> { }
      fn()
      return ack: "ok"
    end @callEmptyLambda
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Void-returning public functions — wire form is `re: []` (empty positional reply).
  // Two surface forms produce it:
  //   (a) empty body block        `{}`
  //   (b) empty tuple value    `()`     (as the tail, or with `return`)
  // Both yield the unassignable type `()`.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('void return — public functions, empty body {} — inline delimited empty body — () { } replies re: []', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inlineEmpty', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, empty body — an empty lineal body replies re: []', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'linealHeaderEmpty', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — delimited body, implicit () tail', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'delimImplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — delimited body, explicit -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'delimExplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — delimited body, ->() no space', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'delimTight', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — single-line inline -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'inlineArrow', fr: 'c' } },
      { output: expect.objectContaining({ id: '4', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — lineal body, implicit () tail', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'linealImplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '5', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — lineal body, explicit -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'linealExplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '6', re: [], to: 'c' }) },
    );
  });

  it('void return — public functions, () as tail value — lineal body, ->() no space', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'linealTight', fr: 'c' } },
      { output: expect.objectContaining({ id: '7', re: [], to: 'c' }) },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Private (lambda / lineal) functions — same forms, called from a wrapper handler.
  // The wrapper discards the void result (you cannot bind it) and replies with "ok"
  // so we can assert the call completed cleanly.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('void return — private functions, empty body {} — private lambda with empty body — call completes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callEmptyLambda', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { ack: 'ok' }, to: 'c' }) },
    );
  });
});

describe('void return — private functions, () as tail value', () => {
  // Inline (lambda) forms — lambdas declared inside the handler body.
  const lambdaScript = `
    @callDelimImplicit = () -->
      fn = () -> { () }
      fn()
      return ack: "ok"
    end @callDelimImplicit

    @callDelimExplicit = () -->
      fn = () -> { return () }
      fn()
      return ack: "ok"
    end @callDelimExplicit

    @callInlineArrow = () -->
      fn = () -> ()
      fn()
      return ack: "ok"
    end @callInlineArrow
  `;

  // Lineal-form private functions are declared at top level (not nested inside
  // a handler — that would promote them to top level and conflict).
  const linealScript = `
    voidImplicit = () -->
      ()
    end voidImplicit

    voidExplicit = () -->
      return ()
    end voidExplicit

    voidTight = () -->
      return ()
    end voidTight
  `;

  it('lambda { () } — implicit tail', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '1', op: 'callDelimImplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { ack: 'ok' }, to: 'c' }) },
    );
  });

  it('lambda { return () } — explicit return', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '2', op: 'callDelimExplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: { ack: 'ok' }, to: 'c' }) },
    );
  });

  it('lambda () -> () — single-line', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '3', op: 'callInlineArrow', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', re: { ack: 'ok' }, to: 'c' }) },
    );
  });

  it('lineal fn — implicit () tail', async () => {
    await expectBehavior(linealScript,
      { input: { id: '4', test: { op: '~voidImplicit' }, fr: 't' } },
      { output: expect.objectContaining({ id: '4', re: [], to: 't' }) },
    );
  });

  it('lineal fn — explicit -> ()', async () => {
    await expectBehavior(linealScript,
      { input: { id: '5', test: { op: '~voidExplicit' }, fr: 't' } },
      { output: expect.objectContaining({ id: '5', re: [], to: 't' }) },
    );
  });

  it('lineal fn — ->() tight', async () => {
    await expectBehavior(linealScript,
      { input: { id: '6', test: { op: '~voidTight' }, fr: 't' } },
      { output: expect.objectContaining({ id: '6', re: [], to: 't' }) },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors — `()` is the unassignable type. Binding it must fail.
// ═══════════════════════════════════════════════════════════════════════════════

describe('void return — compile errors', () => {
  it('cannot bind result of empty-body lambda to a typed name', () => {
    expect(() => compileSource(`
      @test = () -->
        fn = () -> { }
        x Integer = fn()
        return :x
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });

  it('cannot bind result of -> () lambda', () => {
    expect(() => compileSource(`
      @test = () -->
        fn = () -> ()
        x = fn()
        return :x
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });

  it('cannot use () as an argument to another function', () => {
    expect(() => compileSource(`
      @test = () -->
        fn = () -> ()
        double = (n Integer) -> n * 2
        result Integer = double(fn())
        return :result
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });

  it('cannot use () in an arithmetic expression', () => {
    expect(() => compileSource(`
      @test = () -->
        fn = () -> ()
        x Integer = 1 + fn()
        return :x
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });

  it('cannot use () as a reply field value', () => {
    expect(() => compileSource(`
      @test = () -->
        fn = () -> ()
        return result: fn()
      end @test
    `)).toThrow(/cannot.*use|unassignable|\(\)/i);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// The literal `()` is the empty tuple, a value (notes/overloads-are-tuples-2026-12-15.md):
// a void function's reply is no value, and `()` is. A bind or an operator of another
// type refuses it, as it refuses any tuple. A tuple alone in a call's parens is its args.
// ═══════════════════════════════════════════════════════════════════════════════

describe('the `()` literal is the empty tuple — compile errors', () => {
  it('a bind of another type', () => {
    expect(() => compileSource(`
      @test = () -->
        x Integer = ()
        return :x
      end @test
    `)).toThrow("Cannot bind 'x Integer' to a value that is ()");
  });

  it('alone in a call\'s parens: no args', () => {
    expect(() => compileSource(`
      noop = (a Integer) -> a
      @test = () -->
        result = noop(())
        return :result
      end @test
    `)).toThrow("'noop()' call doesn't match any function signature");
  });

  it('in an arithmetic expression', () => {
    expect(() => compileSource(`
      @test = () -->
        x Integer = 1 + ()
        return :x
      end @test
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got an Integer and a ()");
  });
});
