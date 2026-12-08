import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// RHS tuple literal, bound whole: `s = a, b`
// ═══════════════════════════════════════════════════════════════════════════════

describe('RHS object literal', () => {
  const script = String.raw`
    \ positional

    @posTwo = () -->
      a Integer = 10
      b Integer = 20
      s = a, b
      return ...s
    end @posTwo

    @posThree = () -->
      a Integer = 1
      b Integer = 2
      c Integer = 3
      s = a, b, c
      return ...s
    end @posThree

    @posTyped = () -->
      a Integer = 7
      b Integer = 8
      s (Integer, Integer) = (a, b)
      return ...s
    end @posTyped

    \ named

    @namedSigil = () -->
      a Integer = 11
      b Integer = 22
      s = :a, :b
      return ...s
    end @namedSigil

    @namedKeyValue = () -->
      s = x: 5, y: 10
      return ...s
    end @namedKeyValue

    \ mixed

    @mixedSigil = () -->
      a Integer = 1
      b Integer = 2
      c Integer = 30
      d Integer = 40
      s = a, b, :c, :d
      return ...s
    end @mixedSigil

    @mixedLiteral = () -->
      s = 1, 2, x: "val"
      return ...s
    end @mixedLiteral

    \ destructure roundtrip

    @roundtrip = () -->
      x Integer = 5
      y Integer = 6
      s = x, y
      a, b = s
      return sum: (a + b) as Integer
    end @roundtrip
  `;

  it('s = a, b — 2-positional object', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'posTwo', from: 'c' } },
      { output: { id: '1', re: [10, 20], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('s = a, b, c — 3-positional object', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'posThree', from: 'c' } },
      { output: { id: '2', re: [1, 2, 3], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it('s (Integer, Integer) = (a, b) — typed by its shape', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'posTyped', from: 'c' } },
      { output: { id: '3', re: [7, 8], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('s = :a, :b — named sigil object', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'namedSigil', from: 'c' } },
      { output: { id: '4', re: [{ a: 11, b: 22 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });

  it('s = x: 5, y: 10 — key-value named object', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'namedKeyValue', from: 'c' } },
      { output: { id: '5', re: [{ x: 5, y: 10 }], ty: [{ x: 'Integer', y: 'Integer' }], to: 'c' } },
    );
  });

  it('s = a, b, :c, :d — mixed positional + named', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'mixedSigil', from: 'c' } },
      { output: { id: '6', re: [1, 2, { c: 30, d: 40 }], ty: ['Integer', 'Integer', { c: 'Integer', d: 'Integer' }], to: 'c' } },
    );
  });

  it('s = 1, 2, x: "val" — mixed with literal and key-value', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'mixedLiteral', from: 'c' } },
      { output: { id: '7', re: [1, 2, { x: 'val' }], ty: ['Integer', 'Integer', { x: 'Text' }], to: 'c' } },
    );
  });

  it('a, b = s where s was built as a literal', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'roundtrip', from: 'c' } },
      { output: { id: '8', 'ty': [{ sum: 'Integer' }], re: [{ sum: 11 }], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// A tuple in parens on a bind: the same as its bare form. Parens with a top-level comma, a
// `key:` or a `:name` hold a tuple; anything else in parens groups. A bind of one binds the
// tuple, typed by its shape or by the shape written (notes/tuple-is-a-form-2026-12-07.md).
// ═══════════════════════════════════════════════════════════════════════════════

describe('a tuple in parens on a bind', () => {
  const script = `
    @named = {
      a Integer = 3
      x = (:a)
      return ...x
    }
    @namedTwo = {
      a Integer = 3
      b Integer = 4
      x = (:a, :b)
      return ...x
    }
    @mixed = {
      x = (1, b: 2)
      return x
    }
    @typedPositional = {
      x (Integer, Integer) = (1, 2)
      return ...x
    }
    @typedKeyed = {
      x (a: Integer) = (a: 1)
      return ...x
    }
    @typedBare = {
      x = a: 1
      return ...x
    }
    @grouped = {
      a Integer = 1
      b Integer = 2
      x = (a)
      y = (a + b)
      return x, y
    }
    @destructured = {
      :a, :b = (a: 1, b: 2)
      return sum: (a + b) as Integer
    }
    @function = {
      g = (n: Integer) -> n + 1
      k Integer = g(n: 2)
      return k
    }

    @soleParens = {
      (x) = (1)
      return x
    }
    @soleNamedLeft = {
      (x) = (1, k: 2)
      return x
    }
    @namedOnly = {
      :a, :b = (a: 1, b: 2, c: 3)
      return sum: (a + b) as Integer
    }
    @discard = {
      (x, _) = 1, 2
      return x
    }
    @rest = {
      x, ... = 1, 2
      return x
    }
  `;

  it('named: x = (:a)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', from: 'c' } },
      { output: { id: '1', re: [{ a: 3 }], ty: [{ a: 'Integer' }], to: 'c' } },
    );
  });

  it('named: x = (:a, :b)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedTwo', from: 'c' } },
      { output: { id: '1', re: [{ a: 3, b: 4 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });

  it('x = (1, b: 2): the name binds the tuple', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', from: 'c' } },
      { output: { id: '1', re: [1, { b: 2 }], ty: ['Integer', { b: 'Integer' }], to: 'c' } },
    );
  });

  it('typed: x (Integer, Integer) = (1, 2)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedPositional', from: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('typed: x (a: Integer) = (a: 1)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedKeyed', from: 'c' } },
      { output: { id: '1', re: [{ a: 1 }], ty: [{ a: 'Integer' }], to: 'c' } },
    );
  });

  it('bare: x = a: 1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedBare', from: 'c' } },
      { output: { id: '1', re: [{ a: 1 }], ty: [{ a: 'Integer' }], to: 'c' } },
    );
  });

  it('(a) and (a + b) are the plain value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'grouped', from: 'c' } },
      { output: { id: '1', re: [1, 3], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a destructure from one: :a, :b = (a: 1, b: 2)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: [{ sum: 3 }], ty: [{ sum: 'Integer' }], to: 'c' } },
    );
  });

  it('(n: Integer) -> … is still a function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'function', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  // A tuple destructures with every positional value accounted for: by a name, `_`, or a closing
  // `...`. Named values may be left. Parentheses change nothing: `(x) = v` is `x = v`.
  // notes/a-type-value-destructures-only-by-spread-2026-12-05.md.
  describe('a tuple destructured', () => {
    it('(x) = (1): its one value', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'soleParens', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      );
    });

    it('(x) = (1, k: 2): a named value may be left', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'soleNamedLeft', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      );
    });

    it(':a, :b = (a: 1, b: 2, c: 3): named values may be left', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'namedOnly', from: 'c' } },
        { output: { id: '1', re: [{ sum: 3 }], ty: [{ sum: 'Integer' }], to: 'c' } },
      );
    });

    it('(x, _) = 1, 2: _ accounts for a value', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'discard', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      );
    });

    it('x, ... = 1, 2: a closing ... takes the rest', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'rest', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      );
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time checks
// ═══════════════════════════════════════════════════════════════════════════════

describe('a tuple — compile-time checks', () => {
  it('(x) = 1, 2 — one name takes one positional value: an arity mismatch', () => {
    expect(() => compileSource(`
      @go = {
        (x) = 1, 2
        return x
      }
    `)).toThrow("Arity mismatch: '(x) = (1, 2)' takes 1 positional value, and the tuple holds 2");
  });

  it('x, y = 1, 2, 3 — every positional value is accounted for', () => {
    expect(() => compileSource(`
      @go = {
        x, y = 1, 2, 3
        return x
      }
    `)).toThrow("Arity mismatch: 'x, y = (1, 2, 3)' takes 2 positional values, and the tuple holds 3");
  });

  it('Tuple is not a type: a tuple is typed by its shape', () => {
    expect(() => compileSource(`
      @test = {
        a Tuple = (1, 2)
        return ...a
      }
    `)).toThrow("'Tuple' is not a type");
  });

  it('Tuple(…) is not defined: parens build a tuple', () => {
    expect(() => compileSource(`
      @test = {
        a = Tuple(1, 2)
        return ...a
      }
    `)).toThrow("'Tuple' is not defined");
  });

  it(':a, :b = (a: 1) — missing field b throws', () => {
    expect(() => compileSource(`
      @test = () -->
        :a, :b = (a: 1)
        return result: a
      end @test
    `)).toThrow(/Field 'b' not found/);
  });
});
