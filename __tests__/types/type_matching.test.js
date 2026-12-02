import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Named params
// ═══════════════════════════════════════════════════════════════════════════════

describe('type matching — named params', () => {
  const script = '@add = (a: Integer, b: Integer) -> sum: a + b\n';

  it('exact named match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ a: 3, b: 4 }], 'add'], 'ty': [[{ a: 'Integer', b: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 7 }], to: 'c' } },
    );
  });

  it('named type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ a: 'x', b: 'y' }], 'add'], 'ty': [[{ a: 'Text', b: 'Text' }]], from: 'c' } },
      { output: { id: '2', ex: { 'add': 'unhandled' }, to: 'c' } },
    );
  });

  it('required named param absent → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ a: 3 }], 'add'], 'ty': [[{ a: 'Integer' }]], from: 'c' } },
      { output: { id: '3', ex: { 'add': 'unhandled' }, to: 'c' } },
    );
  });

  it('extra named field still matches', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ a: 3, b: 4, c: 99 }], 'add'], 'ty': [[{ a: 'Integer', b: 'Integer', c: 'Integer' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ sum: 'Integer' }], re: [{ sum: 7 }], to: 'c' } },
    );
  });

  it('missing ty → schema_required', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[{ a: 3, b: 4 }], 'add'], from: 'c' } },
      { output: { id: '5', ex: { 'add': 'schema_required' }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Positional params
// ═══════════════════════════════════════════════════════════════════════════════

describe('type matching — positional params', () => {
  const script = '@mult = (a Integer, b Integer) -> product: a * b\n';

  it('exact positional match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 5], 'mult'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', 'ty': [{ product: 'Integer' }], re: [{ product: 15 }], to: 'c' } },
    );
  });

  it('positional type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [['a', 'b'], 'mult'], 'ty': [['Text', 'Text']], from: 'c' } },
      { output: { id: '2', ex: { 'mult': 'unhandled' }, to: 'c' } },
    );
  });

  it('too few positionals → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[3], 'mult'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '3', ex: { 'mult': 'unhandled' }, to: 'c' } },
    );
  });

  it('too many positionals → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[3, 5, 7], 'mult'], 'ty': [['Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '4', ex: { 'mult': 'unhandled' }, to: 'c' } },
    );
  });
});

describe('type matching — runtime', () => {
  const script = String.raw`
    \ type matching — mixed params + ...args
    @mash = (a Integer, b Integer, label: Text) -> result: a + b
    @import = (...args) ->(...args)

    \ type matching — overloading
    @greet = (name: Integer) -> msg: "number"
    @greet << (name: Text) -> msg: "text"

    \ type matching — key-mapped params
    @lettersTwo = (a: alpha Text, b: beta Integer) -> result: alpha
    @mashKeyed = (x Integer, a: alpha Text) -> result: x
    @lettersSigil = (a: alpha Text, c: Integer) -> result: alpha
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Mixed params + ...args
  // ═══════════════════════════════════════════════════════════════════════════════

  it('type matching — mixed params + ...args — mixed positional + named match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 4, { label: 'hi' }], 'mash'], 'ty': [['Integer', 'Integer', { label: 'Text' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  it('type matching — mixed params + ...args — mixed — positional type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [['x', 'y', { label: 'hi' }], 'mash'], 'ty': [['Text', 'Text', { label: 'Text' }]], from: 'c' } },
      { output: { id: '2', ex: { 'mash': 'unhandled' }, to: 'c' } },
    );
  });

  it('type matching — mixed params + ...args — mixed — named type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[3, 4, { label: 42 }], 'mash'], 'ty': [['Integer', 'Integer', { label: 'Integer' }]], from: 'c' } },
      { output: { id: '3', ex: { 'mash': 'unhandled' }, to: 'c' } },
    );
  });

  it('type matching — mixed params + ...args — ...args matches named payload with ty', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ x: 1 }], 'import'], 'ty': [[{ x: 'Integer' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ x: 'Integer' }], re: [{ x: 1 }], to: 'c' } },
    );
  });

  it('type matching — mixed params + ...args — ...args without ty → schema_required', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[{ x: 1 }], 'import'], from: 'c' } },
      { output: { id: '5', ex: { 'import': 'schema_required' }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Overloading (same op, different types)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('type matching — overloading — Integer message routes to first overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ name: 42 }], 'greet'], 'ty': [[{ name: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ msg: 'Text' }], re: [{ msg: 'number' }], to: 'c' } },
    );
  });

  it('type matching — overloading — Text message routes to second overload', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ name: 'Alice' }], 'greet'], 'ty': [[{ name: 'Text' }]], from: 'c' } },
      { output: { id: '2', 'ty': [{ msg: 'Text' }], re: [{ msg: 'text' }], to: 'c' } },
    );
  });

  it('type matching — overloading — Boolean message → unhandled (no matching overload)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ name: true }], 'greet'], 'ty': [[{ name: 'Boolean' }]], from: 'c' } },
      { output: { id: '3', ex: { 'greet': 'unhandled' }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Key-mapped (longhand) named params
  // ═══════════════════════════════════════════════════════════════════════════════

  it('type matching — key-mapped params — exact key-mapped match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ a: 'hello', b: 42 }], 'lettersTwo'], 'ty': [[{ a: 'Text', b: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ a: 'hello', b: 'nope' }], 'lettersTwo'], 'ty': [[{ a: 'Text', b: 'Text' }]], from: 'c' } },
      { output: { id: '2', ex: { 'lettersTwo': 'unhandled' }, to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped missing key → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ a: 'hello' }], 'lettersTwo'], 'ty': [[{ a: 'Text' }]], from: 'c' } },
      { output: { id: '3', ex: { 'lettersTwo': 'unhandled' }, to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped + positional match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[7, { a: 'hi' }], 'mashKeyed'], 'ty': [['Integer', { a: 'Text' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped + positional — positional type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [['nope', { a: 'hi' }], 'mashKeyed'], 'ty': [['Text', { a: 'Text' }]], from: 'c' } },
      { output: { id: '5', ex: { 'mashKeyed': 'unhandled' }, to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped + sigil shorthand match dispatches', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: [[{ a: 'hi', c: 5 }], 'lettersSigil'], 'ty': [[{ a: 'Text', c: 'Integer' }]], from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'Text' }], re: [{ result: 'hi' }], to: 'c' } },
    );
  });

  it('type matching — key-mapped params — key-mapped + sigil — sigil type mismatch → unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: [[{ a: 'hi', c: 'nope' }], 'lettersSigil'], 'ty': [[{ a: 'Text', c: 'Text' }]], from: 'c' } },
      { output: { id: '7', ex: { 'lettersSigil': 'unhandled' }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('type matching — compile errors', () => {
  it('named param without type annotation throws', () => {
    expect(() => compileSource('@add = (a:, b: Integer) -> sum: a + b\n')).toThrow(
      /requires a type annotation/,
    );
  });
});
