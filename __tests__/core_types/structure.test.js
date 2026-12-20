import { expectBehavior, compileSource } from '../helpers.js';

describe('structure — runtime', () => {
  const script = String.raw`
    \ ...args rest binding
    @pass = (...args) ->(...args)
    @passSpacious = (
      ...args
    ) -->
      return
        ...args
    end @passSpacious

    \ Tuple destructuring
    @namedTwo    = (...args) -> { :a, :b = args;    return result: a }
    @namedOne    = (...args) -> { :a = args;         return result: a }
    @namedParen  = (...args) -> { (:a, :b) = args;   return result: a }
    @posTwo      = (...args) -> { a, b = args;       return result: a }
    @posIndex    = (...args) -> { a = args[0];       return result: a }
    @posParen    = (...args) -> { (a, b) = args;     return result: a }
    @posPrefix   = (...args) -> { a, ... = args;     return result: a }
    @posSole     = (...args) -> { (a) = args;        return result: a }
    @mixedThree  = (...args) -> { a, b, :c = args;   return result: a }
    @mixedParen  = (...args) -> { (a, b, :c) = args; return result: c }
    @keyMap      = (...args) -> { a: x = args;       return result: x }
    @keyMapParen = (...args) -> { (a: x) = args;     return result: x }
    \ Tuple accessors
    @accessFirst  = (...args) -> { x = args[0];   return result: x }
    @accessSecond = (...args) -> { x = args[1];   return result: x }
    @accessNamed  = (...args) -> { x = args["a"]; return result: x }

    \ a lambda's rest param
    @lambdaRest = () -> {
      w = (...a) -> a[1]
      return w(1, "b")
    }
    @lambdaRestBraced = () -> {
      w = (...a) -> { return a[0] }
      return w(3, "b")
    }
    @lambdaRestNamed = () -> {
      w = (...a) -> a["k"]
      return w(1, k: "n")
    }
    \ a term given last to a rest param is a value, never the named args
    term P(x: Integer)
    @termLast = {
      w = (...a) -> a[1]
      p P = w(1, P(x: 2))
      return p.x
    }
    @handlerTermLast = (...xs) -> {
      p P = xs[1]
      return p.x
    }
    @callHandler = { return @handlerTermLast(1, P(x: 3)) }
    \ a lambda's rest param in a private function and in a class's
    restHelper = () : Text -> {
      w = (...a) -> a[1]
      return w(1, "h")
    }
    @inPrivate = { return restHelper() }
    RestK = () -> *{
      @k = () -> {
        w = (...a) -> a[1]
        return w(1, "k")
      }
    }
    @inClass = { k = RestK(); x Text = k.k(); return x }

    \ a tuple built in parens
    @constructClosure = (
      ...args
    ) -->
      x Integer = 10
      f = { x }
      s = (fn: &f)
      :fn = s
      result Integer = fn()
      return result
    end @constructClosure

    @constructLive = () -->
      x Integer = 10
      :fn = (fn: { x })
      x = 20
      result Integer = fn()
      return result
    end @constructLive

    @constructTyped = (
      ...args
    ) -->
      a, b = args
      s = (a, b)
      return (...s)
    end @constructTyped

    @constructNamed = () -->
      s = (a: "alpha", b: "beta")
      return (...s)
    end @constructNamed

    @constructMixed = () -->
      s = (1, 2, x: "extra")
      return (...s)
    end @constructMixed

    \ a tuple returned
    @rawStructureTwoArity = () -->
      s = (100, 200)
      return s
    end @rawStructureTwoArity
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // ...args rest binding
  // ═══════════════════════════════════════════════════════════════════════════════

  it('...args rest binding — named payload passes through — pack/splat roundtrip', async () => {
    await expectBehavior(script, { input: { id: '1', op: { pass: { a: 1, b: 2 } }, 'ty': { a: 'Integer', b: 'Integer' }, fr: 'c' } }, { output: { id: '1', 'ty': { a: 'Integer', b: 'Integer' }, re: { a: 1, b: 2 }, to: 'c' } });
  });

  it('...args rest binding — positional payload passes through — pack/splat roundtrip', async () => {
    await expectBehavior(script, { input: { id: '2', op: { pass: [1, 2] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '2', 'ty': ['Integer', 'Integer'], re: [1, 2], to: 'c' } });
  });

  it('...args rest binding — mixed payload passes through — pack/splat roundtrip', async () => {
    await expectBehavior(script, { input: { id: '3', op: { pass: [1, 2, { c: 3 }] }, 'ty': ['Integer', 'Integer', { c: 'Integer' }], fr: 'c' } }, { output: { id: '3', 'ty': ['Integer', 'Integer', { c: 'Integer' }], re: [1, 2, { c: 3 }], to: 'c' } });
  });

  it('...args rest binding — lineal form', async () => {
    await expectBehavior(script, { input: { id: '5', op: { passSpacious: { a: 1, b: 2 } }, 'ty': { a: 'Integer', b: 'Integer' }, fr: 'c' } }, { output: { id: '5', 'ty': { a: 'Integer', b: 'Integer' }, re: { a: 1, b: 2 }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Tuple destructuring
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Tuple destructuring — named — :a, :b = args', async () => {
    await expectBehavior(script, { input: { id: '1', op: { namedTwo: { a: 10, b: 20 } }, 'ty': { a: 'Integer', b: 'Integer' }, fr: 'c' } }, { output: { id: '1', re: { result: 10 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — named — :a = args (extra keys ignored)', async () => {
    await expectBehavior(script, { input: { id: '2', op: { namedOne: { a: 99, b: 2, c: 3 } }, 'ty': { a: 'Integer', b: 'Integer', c: 'Integer' }, fr: 'c' } }, { output: { id: '2', re: { result: 99 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — named — paren form', async () => {
    await expectBehavior(script, { input: { id: '3', op: { namedParen: { a: 7, b: 8 } }, 'ty': { a: 'Integer', b: 'Integer' }, fr: 'c' } }, { output: { id: '3', re: { result: 7 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — a, b = args', async () => {
    await expectBehavior(script, { input: { id: '4', op: { posTwo: [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '4', re: { result: 3 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — a = args[0]', async () => {
    await expectBehavior(script, { input: { id: '5', op: { posIndex: [42, 99, 1] }, 'ty': ['Integer', 'Integer', 'Integer'], fr: 'c' } }, { output: { id: '5', re: { result: 42 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — paren form', async () => {
    await expectBehavior(script, { input: { id: '6', op: { posParen: [5, 6] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '6', re: { result: 5 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — a, ... = args takes the first and leaves the rest', async () => {
    await expectBehavior(script, { input: { id: '7', op: { posPrefix: [11, 22, { k: 3 }] }, 'ty': ['Integer', 'Integer', { k: 'Integer' }], fr: 'c' } }, { output: { id: '7', re: { result: 11 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — (a) = args takes the one positional value', async () => {
    await expectBehavior(script, { input: { id: '7', op: { posSole: 11 }, 'ty': 'Integer', fr: 'c' } }, { output: { id: '7', re: { result: 11 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — (a) = args of more than one value fails', async () => {
    await expectBehavior(script, { input: { id: '7', op: { posSole: [11, 22] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '7', ex: { posSole: 'Arity mismatch: (a) = … takes one positional value, and got 2' }, to: 'c' } });
  });

  it('Tuple destructuring — positional — (a) = args of one positional and a named value takes the positional', async () => {
    await expectBehavior(script, { input: { id: '7', op: { posSole: [11, { k: 3 }] }, 'ty': ['Integer', { k: 'Integer' }], fr: 'c' } }, { output: { id: '7', re: { result: 11 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — mixed — a, b, :c = args', async () => {
    await expectBehavior(script, { input: { id: '8', op: { mixedThree: [1, 2, { c: 3 }] }, 'ty': ['Integer', 'Integer', { c: 'Integer' }], fr: 'c' } }, { output: { id: '8', re: { result: 1 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — mixed — paren form, uses named field', async () => {
    await expectBehavior(script, { input: { id: '9', op: { mixedParen: [1, 2, { c: 99 }] }, 'ty': ['Integer', 'Integer', { c: 'Integer' }], fr: 'c' } }, { output: { id: '9', re: { result: 99 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — key-mapped — a: x = args', async () => {
    await expectBehavior(script, { input: { id: '10', op: { keyMap: { a: 55 } }, 'ty': { a: 'Integer' }, fr: 'c' } }, { output: { id: '10', re: { result: 55 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple destructuring — key-mapped — paren form', async () => {
    await expectBehavior(script, { input: { id: '11', op: { keyMapParen: { a: 77 } }, 'ty': { a: 'Integer' }, fr: 'c' } }, { output: { id: '11', re: { result: 77 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Tuple accessors
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Tuple accessors — args[0] reads first positional', async () => {
    await expectBehavior(script, { input: { id: '1', op: { accessFirst: [42, 99] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '1', re: { result: 42 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple accessors — args[1] reads second positional', async () => {
    await expectBehavior(script, { input: { id: '2', op: { accessSecond: [10, 20] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '2', re: { result: 20 }, ty: { result: 'Integer' }, to: 'c' } });
  });

  it('Tuple accessors — args["a"] reads named field', async () => {
    await expectBehavior(script, { input: { id: '3', op: { accessNamed: { a: 'hello' } }, 'ty': { a: 'Text' }, fr: 'c' } }, { output: { id: '3', re: { result: 'hello' }, ty: { result: 'Text' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // a tuple built in parens
  // ═══════════════════════════════════════════════════════════════════════════════

  it('tuple literal — function closure preserved through destructure', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'constructClosure', fr: 'c' } }, { output: { id: '2', 'ty': 'Integer', re: 10, to: 'c' } });
  });

  it('tuple literal — a function held in a tuple observes capture-time binding', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'constructLive', fr: 'c' } }, { output: { id: '3', 'ty': 'Integer', re: 10, to: 'c' } });
  });

  it('tuple literal — (a, b) from typed locals carries types through', async () => {
    await expectBehavior(script, { input: { id: '4', op: { constructTyped: [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'c' } }, { output: { id: '4', 'ty': ['Integer', 'Integer'], re: [3, 4], to: 'c' } });
  });

  it('tuple literal — (k: v, …) builds a named tuple', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'constructNamed', fr: 'c' } }, { output: { id: '5', re: { a: 'alpha', b: 'beta' }, ty: { a: 'Text', b: 'Text' }, to: 'c' } });
  });

  it('tuple literal — (v, k: v) builds a mixed tuple', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'constructMixed', fr: 'c' } }, { output: { id: '6', re: [1, 2, { x: 'extra' }], ty: ['Integer', 'Integer', { x: 'Text' }], to: 'c' } });
  });

  it('a lambda\'s rest param: its args by place, braced, and by name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaRest', fr: 'c' } },
      { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'lambdaRestBraced', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'lambdaRestNamed', fr: 'c' } },
      { output: { id: '3', re: 'n', ty: 'Text', to: 'c' } },
    );
  });

  it('a term given last to a lambda\'s or a handler\'s rest param is a value, not the named args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'termLast', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'callHandler', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda\'s rest param in a private function and in a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inPrivate', fr: 'c' } },
      { output: { id: '1', re: 'h', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'inClass', fr: 'c' } },
      { output: { id: '2', re: 'k', ty: 'Text', to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // a tuple returned
  // ═══════════════════════════════════════════════════════════════════════════════

  // Returning a sole tuple spreads it (see functions/return_object.test.js).
  it('tuple return — a two-value tuple returns its positionals', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'rawStructureTwoArity', fr: 'c' } }, { output: expect.objectContaining({ id: '2', re: [100, 200], to: 'c' }) });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('Tuple destructuring — compile errors', () => {
  it('a comma in a destructure is followed by a name', () => {
    expect(() => compileSource(`
      @go = (...args) -> {
        (a,) = args
        return result: a
      }
    `)).toThrow();
  });

  it('Tuple is not a type: an untyped rest param holds any shape', () => {
    expect(() => compileSource(`
      @go = (...args Tuple) -> {
        return ...args
      }
    `)).toThrow("'Tuple' is not a type");
  });
});

// A destructure accounts for every positional value: short of values, it fails naming the slot
// it can't fill; past them, it fails on the count. A closing `...` takes the rest.
describe('Tuple destructuring — runtime errors', () => {
  const script = `
    @test = (
      ...args
    ) -->
      a, b, c = args
      return result: a
    end @test
    @prefix = (...args) -> {
      a Integer, b Integer, ... = args
      return result: a + b
    }
  `;
  it('a, b, c = args — too few positionals is a runtime error', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { test: [1, 2] }, ty: ['Integer', 'Integer'], fr: 'caller' } },
      { output: { id: '1', ex: { 'test': "Arity mismatch: 'c': the destructure got 2 values for 3" }, to: 'caller' } },
    );
  });

  it('a, b, c = args — too many positionals is a runtime error', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { test: [1, 2, 3, 4] }, ty: ['Integer', 'Integer', 'Integer', 'Integer'], fr: 'caller' } },
      { output: { id: '1', ex: { 'test': 'Arity mismatch: the destructure takes 3 positional values, and got 4' }, to: 'caller' } },
    );
  });

  it('a, b, ... = args — a closing ... takes the rest', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { prefix: [1, 2, 3, 4] }, ty: ['Integer', 'Integer', 'Integer', 'Integer'], fr: 'caller' } },
      { output: { id: '1', ty: { result: 'Integer' }, re: { result: 3 }, to: 'caller' } },
    );
  });

  it(':a, :b, :c = args — missing named key is a runtime error', async () => {
    const script = `
      @test = (
        ...args
      ) -->
        :a, :b, :c = args
        return result: a
      end @test
    `;
    await expectBehavior(script,
      { input: { id: '1', op: { test: { a: 1, b: 2 } }, ty: { a: 'Integer', b: 'Integer' }, fr: 'caller' } },
      { output: { id: '1', ex: { 'test': "'c': no field c to destructure" }, to: 'caller' } },
    );
  });
});
