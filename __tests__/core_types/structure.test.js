import { expectBehavior } from '../helpers.js';

describe('structure — runtime', () => {
  const script = String.raw`
    \ Tuple destructuring, of a tuple held whole
    @namedTwo    = (a: p Integer, b: q Integer) -> { ...args = (a: p, b: q); :a, :b = args;    return result: a }
    @namedOne    = (a: p Integer, b: q Integer, c: r Integer) -> { ...args = (a: p, b: q, c: r); :a = args; return result: a }
    @namedParen  = (a: p Integer, b: q Integer) -> { ...args = (a: p, b: q); (:a, :b) = args;   return result: a }
    @posTwo      = (p Integer, q Integer) -> { ...args = p, q; a, b = args;       return result: a }
    @posIndex    = (p Integer, q Integer, r Integer) -> { ...args = p, q, r; a = args[0]; return result: a }
    @posParen    = (p Integer, q Integer) -> { ...args = p, q; (a, b) = args;     return result: a }
    @posPrefix   = (p Integer, q Integer, k: r Integer) -> { ...args = (p, q, k: r); a, ... = args; return result: a }
    @posSole     = (p Integer) -> { ...args = p; (a) = args;        return result: a }
    @posSoleNamed = (p Integer, k: r Integer) -> { ...args = (p, k: r); (a) = args; return result: a }
    @mixedThree  = (p Integer, q Integer, c: r Integer) -> { ...args = (p, q, c: r); a, b, :c = args;   return result: a }
    @mixedParen  = (p Integer, q Integer, c: r Integer) -> { ...args = (p, q, c: r); (a, b, :c) = args; return result: c }
    @keyMap      = (a: p Integer) -> { ...args = (a: p); a: x = args;       return result: x }
    @keyMapParen = (a: p Integer) -> { ...args = (a: p); (a: x) = args;     return result: x }
    \ Tuple accessors
    @accessFirst  = (p Integer, q Integer) -> { ...args = p, q; x = args[0];   return result: x }
    @accessSecond = (p Integer, q Integer) -> { ...args = p, q; x = args[1];   return result: x }
    @accessNamed  = (a: p Text) -> { ...args = (a: p); x = args["a"]; return result: x }
    @accessTyped  = (p Integer, q Text) -> { ...args = p, q; x Text = args[1]; return result: x }

    \ a tuple built in parens
    @constructClosure = () -->
      x Integer = 10
      f = { x }
      ...s = (fn: &f)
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

    @constructTyped = (a Integer, b Integer) -->
      ...s = (a, b)
      return (...s)
    end @constructTyped

    @constructNamed = () -->
      ...s = (a: "alpha", b: "beta")
      return (...s)
    end @constructNamed

    @constructMixed = () -->
      ...s = (1, 2, x: "extra")
      return (...s)
    end @constructMixed

    \ a tuple returned
    @rawStructureTwoArity = () -->
      ...s = (100, 200)
      return ...s
    end @rawStructureTwoArity
  `;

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

  it('Tuple destructuring — positional — (a) = args of one positional and a named value takes the positional', async () => {
    await expectBehavior(script, { input: { id: '7', op: { posSoleNamed: [11, { k: 3 }] }, 'ty': ['Integer', { k: 'Integer' }], fr: 'c' } }, { output: { id: '7', re: { result: 11 }, ty: { result: 'Integer' }, to: 'c' } });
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

  it('Tuple accessors — args[1] read into a typed bind', async () => {
    await expectBehavior(script, { input: { id: '4', op: { accessTyped: [10, 'q'] }, 'ty': ['Integer', 'Text'], fr: 'c' } }, { output: { id: '4', re: { result: 'q' }, ty: { result: 'Text' }, to: 'c' } });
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

  // ═══════════════════════════════════════════════════════════════════════════════
  // a tuple returned
  // ═══════════════════════════════════════════════════════════════════════════════

  // Returning a sole tuple spreads it (see functions/return_object.test.js).
  it('tuple return — a two-value tuple returns its positionals', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'rawStructureTwoArity', fr: 'c' } }, { output: expect.objectContaining({ id: '2', re: [100, 200], to: 'c' }) });
  });
});
