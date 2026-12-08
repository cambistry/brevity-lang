import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Implicit return from curly-brace functions
//
// In a { body } block, the last expression is the return value.
// The syntax is the same as what would follow -> in an explicit return.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Fixture 1: lambda returns: single and multi-value, sigil, spread, and
//    function-typed assignment ─────────────────────────────────────────────

const lambdas = `
    @intExpr = () -->
      fn = (a Integer) -> { a + 1 }
      result Integer = fn(5)
      return :result
    end @intExpr

    @intExprTyped = () -->
      fn = (a Integer) -> { a + 1 }
      result Integer = fn(5)
      return :result
    end @intExprTyped

    @strLit = () -->
      fn = () -> { "hello" }
      result Text = fn()
      return :result
    end @strLit

    @boolLit = () -->
      fn = () -> { true }
      result Boolean = fn()
      return :result
    end @boolLit

    @varRef = () -->
      fn = (a Integer) -> { x Integer = a * 2; x }
      result Integer = fn(4)
      return :result
    end @varRef

    @assignReturn = () -->
      fn = (a Integer) -> { r Integer = a + 1 }
      result Integer = fn(5)
      return :result
    end @assignReturn

    @sigil = () -->
      fn = (a Integer) -> { x Integer = a + 1; :x }
      x: n = fn(5)
      return x: n
    end @sigil

    @posVars = () -->
      fn = (a Integer, b Integer) -> { a, b }
      x, y = fn(3, 4)
      return :x, :y
    end @posVars

    @posParens = () -->
      fn = (a Integer, b Integer) -> { (a, b) }
      x, y = fn(3, 4)
      return :x, :y
    end @posParens

    @namedVars = () -->
      fn = (a Integer, b Integer) -> { x: a, y: b }
      :x, :y = fn(10, 20)
      return :x, :y
    end @namedVars

    @namedParens = () -->
      fn = (a Integer, b Integer) -> { (x: a, y: b) }
      :x, :y = fn(10, 20)
      return :x, :y
    end @namedParens

    @mixed = () -->
      fn = (a Integer, b Integer, c Integer) -> { a, b, extra: c }
      x, y, :extra = fn(1, 2, 3)
      return :x, :y, :extra
    end @mixed

    @mixedParens = () -->
      fn = (a Integer, b Integer, c Integer) -> { (a, b, extra: c) }
      x, y, :extra = fn(1, 2, 3)
      return :x, :y, :extra
    end @mixedParens

    @mixedLiterals = () -->
      fn = (c Integer, e Integer) -> { 1 as Integer, "text" as Text, c, d: e }
      a, b, x, :d = fn(99, 77)
      return :a, :b, :x, :d
    end @mixedLiterals

    @mixedLiteralsParens = () -->
      fn = (c Integer, e Integer) -> { (1 as Integer, "text" as Text, c, d: e) }
      a, b, x, :d = fn(99, 77)
      return :a, :b, :x, :d
    end @mixedLiteralsParens

    @structSigils = () -->
      fn = (a Integer, b Integer) -> { x Integer = a + 1; y Integer = b + 2; :x, :y }
      x: m, y: n = fn(3, 4)
      return x: m, y: n
    end @structSigils

    @structSigilsParens = () -->
      fn = (a Integer, b Integer) -> { x Integer = a + 1; y Integer = b + 2; (:x, :y) }
      x: m, y: n = fn(3, 4)
      return x: m, y: n
    end @structSigilsParens

    @fnTypedSimple = () -->
      fn (Integer) -> (Boolean) = (x Integer) -> { x > 0 }
      result Boolean = fn(5)
      return :result
    end @fnTypedSimple

    @fnTypedMultistep = () -->
      fn (Integer) -> (Integer) = (x Integer) -> { y = x * 2; y + 1 }
      result Integer = fn(5)
      return :result
    end @fnTypedMultistep
`;

describe('implicit return — single value', () => {
  it('integer expression', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'intExpr', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 6 }], to: 'c' } },
    );
  });

  it('integer expression with explicit type annotation', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'intExprTyped', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 6 }], to: 'c' } },
    );
  });

  it('string literal', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'strLit', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('boolean literal', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'boolLit', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });

  it('variable reference', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'varRef', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 8 }], to: 'c' } },
    );
  });

  it('assignment resolves to assigned value', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'assignReturn', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 6 }], to: 'c' } },
    );
  });
});

describe('implicit return — sigil', () => {
  it(':x — return var x under the "x" key', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'sigil', from: 'c' } },
      { output: { id: '1', re: [{ x: 6 }], ty: [{ x: 'Integer' }], to: 'c' } },
    );
  });
});


describe('implicit return — positional lists', () => {
  it('a, b — two positionals from vars', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'posVars', from: 'c' } },
      { output: { id: '1', re: [{ x: 3, y: 4 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });

  it('(a, b) — with parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'posParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 3, y: 4 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });
});

describe('implicit return — named fields', () => {
  it('x: a, y: b — named', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'namedVars', from: 'c' } },
      { output: { id: '1', re: [{ x: 10, y: 20 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });

  it('(x: a, y: b) — named with parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'namedParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 10, y: 20 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });
});

describe('implicit return — mixed', () => {
  it('a, b, x: y — mixed positional + named', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'mixed', from: 'c' } },
      { output: { id: '1', re: [{ x: 1, y: 2, extra: 3 }], ty: [{ x: 'Integer', y: 'Integer', extra: 'Integer' }], to: 'c' } },
    );
  });

  it('(a, b, x: y) — mixed with parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'mixedParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 1, y: 2, extra: 3 }], ty: [{ x: 'Integer', y: 'Integer', extra: 'Integer' }], to: 'c' } },
    );
  });

  it('1, "text", c, d: e — mixed with literals', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'mixedLiterals', from: 'c' } },
      { output: { id: '1', re: [{ a: 1, b: 'text', x: 99, d: 77 }], ty: [{ a: 'Integer', b: 'Text', x: 'Integer', d: 'Integer' }], to: 'c' } },
    );
  });

  it('(1, "text", c, d: e) — mixed with literals in parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'mixedLiteralsParens', from: 'c' } },
      { output: { id: '1', re: [{ a: 1, b: 'text', x: 99, d: 77 }], ty: [{ a: 'Integer', b: 'Text', x: 'Integer', d: 'Integer' }], to: 'c' } },
    );
  });
});

describe('implicit return — structuring', () => {
  it(':x, :y — structuring (means x: x, y: y)', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'structSigils', from: 'c' } },
      { output: { id: '1', re: [{ x: 4, y: 6 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });

  it('(:x, :y) — structuring with parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'structSigilsParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 4, y: 6 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });
});

// ── Fixture 2: public handler bodies (braced + lineal) ──────────────────────

const publicHandlers = `
    @bracedSigil = { x Integer = 1; :x }
    @bracedMultiSigils = { x Integer = 1; y Integer = 2; :x, :y }
    @bracedParenSigils = { x Integer = 1; y Integer = 2; (:x, :y) }
    @bracedMixed = { x Integer = 1; y Integer = 2; z Integer = 3; x, :y, alias: z }
    @bracedExpr = { "hello" }

    p = () -> "yes"
    @bracedFnCall = { p() }

    @linealSigil = () -->
      x Integer = 1
      :x
    end @linealSigil

    @linealMultiSigils = () -->
      x Integer = 1
      y Integer = 2
      :x, :y
    end @linealMultiSigils

    @linealParenSigils = () -->
      x Integer = 1
      y Integer = 2
      (:x, :y)
    end @linealParenSigils

    @linealMixed = () -->
      x Integer = 1
      y Integer = 2
      z Integer = 3
      x, :y, alias: z
    end @linealMixed
`;

// ═══════════════════════════════════════════════════════════════════════════════
// Implicit return — top-level public handler braced body
// ═══════════════════════════════════════════════════════════════════════════════

describe('implicit return — public handler braced body', () => {
  it('single sigil: :x', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedSigil', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } },
    );
  });

  it('multiple sigils: :x, :y', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedMultiSigils', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 1, y: 2 }], to: 'c' } },
    );
  });

  it('paren-wrapped sigils: (:x, :y)', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedParenSigils', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 1, y: 2 }], to: 'c' } },
    );
  });

  it('mixed positional, sigil, alias: x, :y, alias: z', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedMixed', from: 'c' } },
      { output: { id: '1', 'ty': ['Integer', { y: 'Integer', alias: 'Integer' }], re: [1, { y: 2, alias: 3 }], to: 'c' } },
    );
  });

  it('single expression: "hello"', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedExpr', from: 'c' } },
      { output: { id: '1', re: ['hello'], ty: ['Text'], to: 'c' } },
    );
  });

  it('function call: p()', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'bracedFnCall', from: 'c' } },
      { output: { id: '1', re: ['yes'], ty: ['Text'], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Implicit return — lineal form (no braces)
//
// Same patterns as braced body, but in lineal (spacious) form.
// The parser must recognise sigils, paren-wrapped, and mixed returns
// as implicit returns even without stopToken.
// ═══════════════════════════════════════════════════════════════════════════════

describe('implicit return — public handler lineal body', () => {
  it('single sigil: :x', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'linealSigil', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } },
    );
  });

  it('multiple sigils: :x, :y', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'linealMultiSigils', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 1, y: 2 }], to: 'c' } },
    );
  });

  it('paren-wrapped sigils: (:x, :y)', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'linealParenSigils', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer', y: 'Integer' }], re: [{ x: 1, y: 2 }], to: 'c' } },
    );
  });

  it('mixed positional, sigil, alias: x, :y, alias: z', async () => {
    await expectBehavior(publicHandlers,
      { input: { id: '1', op: 'linealMixed', from: 'c' } },
      { output: { id: '1', 'ty': ['Integer', { y: 'Integer', alias: 'Integer' }], re: [1, { y: 2, alias: 3 }], to: 'c' } },
    );
  });
});


describe('implicit return — spread', () => {
  const lambdas = `
    inner = (
      a Integer
      b Integer
    ) -->
      return (x: a as Integer, y: b as Integer)
    end inner

    @spreadNoParens = () -->
      fn = () -> { args (x: Integer, y: Integer) = inner(3, 4); ...args }
      :x, :y = fn()
      return :x, :y
    end @spreadNoParens

    @spreadParens = () -->
      fn = () -> { args (x: Integer, y: Integer) = inner(3, 4); (...args) }
      :x, :y = fn()
      return :x, :y
    end @spreadParens
  `;

  it('...args — spreading a tuple', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'spreadNoParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 3, y: 4 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });

  it('(...args) — spreading with parens', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'spreadParens', from: 'c' } },
      { output: { id: '1', re: [{ x: 3, y: 4 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });
});

// ── Function-typed assignment (return type inferred from LHS) ───────────────
//
// When the LHS declares a function type (`fn (T) -> (U) = ...`), the literal's
// body does not need to redeclare the return type — it flows in from the LHS.

describe('implicit return — function-typed assignment', () => {
  it('LHS function-type provides return type for braced literal', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'fnTypedSimple', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });

  it('multi-statement body — last expression takes LHS return type', async () => {
    await expectBehavior(lambdas,
      { input: { id: '1', op: 'fnTypedMultistep', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } },
    );
  });
});
