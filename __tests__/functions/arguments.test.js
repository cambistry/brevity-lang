import { expectBehavior, compileSource } from '../helpers.js';

describe('arguments — runtime', () => {
  const script = String.raw`
    \ arguments
    @multInline = (
      a Integer
      b Integer
    ) -->
      x Integer = a * b
      return (x)
    end@multInline

    @multOpen = (
      a Integer
      b Integer
    ) -->
      x Integer = a * b
      return
        x
    end@multOpen

    @keyMapped = (
      outer: inner Text
    ) -->
      return (result: inner)
    end@keyMapped

    @mixed = (
      a Integer
      b Integer
      message: Text
    ) -->
      result Integer = a + b
      return
        result
        comment: message
    end@mixed

    \ optional arguments — positional
    \ typed positional with default

    @posTyped = (
      a Integer
      b Integer = 0
    ) -->
      result Integer = a + b
      return (result)
    end@posTyped

    \ inferred positional (no type annotation)

    @posInferred = (
      a Integer
      b=100
    ) -->
      result Integer = a + b
      return (result)
    end@posInferred

    \ delimited form

    @posDelimited = (a Integer, b Integer = 5) -> {
      result Integer = a + b
      return (result)
    }

    \ type-inferred delimited

    @posInferredDelimited = (a Integer, b=50) -> {
      result Integer = a + b
      return (result)
    }

    \ optional arguments — named
    \ typed named with default

    @namedTyped = (
      a: Text
      b: Text = "world"
    ) -->
      return result: a + " " + b
    end@namedTyped

    \ named, no type, = value

    @namedInferred = (
      a: Text
      b: = "default"
    ) -->
      return result: a + " " + b
    end@namedInferred

    \ optional arguments — mixed
    @mixedOpt = (
      a Integer
      b: Integer = 99
    ) -->
      result Integer = a + b
      return (result)
    end@mixedOpt

    \ optional arguments — lineal function
    combine = (
      a Integer
      b=1000
    ) -->
      result Integer = a + b
      return result: result
    end#combine

    @testLinealBoth = () -->
      result: r Integer = combine(5, 2)
      return :r
    end@testLinealBoth

    @testLinealDefault = () -->
      result: r Integer = combine(5)
      return :r
    end@testLinealDefault
  `;

  it('arguments — positional args — explicit inline', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 5], 'multInline'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [15], to: 'c' } },
    );
  });

  it('arguments — positional args — lineal form', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[3, 5], 'multOpen'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '2', 'ty': ['Integer'], re: [15], to: 'c' } },
    );
  });

  it('arguments — key-mapped arg — outer: inner Text', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ outer: 'hello' }], 'keyMapped'], 'ty': [[{ outer: 'Text' }]], from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('arguments — mixed positional + named args', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[1, 2, { message: 'add this' }], 'mixed'], 'ty': [['Integer', 'Integer', { message: 'Text' }]], from: 'c' } },
      { output: { id: '4', 'ty': ['Integer', { comment: 'Text' }], re: [3, { comment: 'add this' }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — positional
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — positional — typed — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 7], 'posTyped'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [10], to: 'c' } },
    );
  });

  it('optional arguments — positional — typed — optional omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[3], 'posTyped'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '2', 'ty': ['Integer'], re: [3], to: 'c' } },
    );
  });

  it('optional arguments — positional — inferred — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[3, 7], 'posInferred'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '3', 'ty': ['Integer'], re: [10], to: 'c' } },
    );
  });

  it('optional arguments — positional — inferred — optional omitted, default 100 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[3], 'posInferred'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '4', 'ty': ['Integer'], re: [103], to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[10, 20], 'posDelimited'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '5', 'ty': ['Integer'], re: [30], to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited — optional omitted, default 5 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: [[10], 'posDelimited'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '6', 'ty': ['Integer'], re: [15], to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited inferred — optional omitted, default 50 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: [[10], 'posInferredDelimited'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '7', 'ty': ['Integer'], re: [60], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — named
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — named — typed — both named args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ a: 'hey', b: 'there' }], 'namedTyped'], 'ty': [[{ a: 'Text', b: 'Text' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hey there' }], to: 'c' } },
    );
  });

  it('optional arguments — named — typed — optional named omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ a: 'hello' }], 'namedTyped'], 'ty': [[{ a: 'Text' }]], from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });

  it('optional arguments — named — inferred — both named args provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ a: 'hey', b: 'there' }], 'namedInferred'], 'ty': [[{ a: 'Text', b: 'Text' }]], from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'hey there' }], to: 'c' } },
    );
  });

  it('optional arguments — named — inferred — optional named omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ a: 'hello' }], 'namedInferred'], 'ty': [[{ a: 'Text' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Text' }], re: [{ result: 'hello default' }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — mixed positional + named
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — mixed — positional + named both provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[10, { b: 5 }], 'mixedOpt'], 'ty': [['Integer', { b: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [15], to: 'c' } },
    );
  });

  it('optional arguments — mixed — named optional omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[10], 'mixedOpt'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '2', 'ty': ['Integer'], re: [109], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — lineal function form
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — lineal function — lineal fn — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLinealBoth', from: 'c' } },
      { output: { id: '1', 'ty': [{ r: 'Integer' }], re: [{ r: 7 }], to: 'c' } },
    );
  });

  it('optional arguments — lineal function — lineal fn — optional uses default 1000', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testLinealDefault', from: 'c' } },
      { output: { id: '2', 'ty': [{ r: 'Integer' }], re: [{ r: 1005 }], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Optional arguments — compilation checks
// ═══════════════════════════════════════════════════════════════════════════════

describe('optional arguments — compilation', () => {
  it('positional optional must come after required positionals', () => {
    expect(() => compileSource(`
      @bad = (
        a Integer = 0
        b Integer
      ) -->
        return (a)
      end@bad
    `)).toThrow();
  });

  it('typed positional with default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a Integer
        b Integer = 5
      ) -->
        result Integer = a + b
        return (result)
      end@ok
    `)).not.toThrow();
  });

  it('inferred type from default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a Integer
        b=5
      ) -->
        result Integer = a + b
        return (result)
      end@ok
    `)).not.toThrow();
  });

  it('named with default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a: Text
        b: Text = "x"
      ) -->
        return result: a
      end@ok
    `)).not.toThrow();
  });

  it('named shorthand default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a: Text
        b: = "x"
      ) -->
        return result: a
      end@ok
    `)).not.toThrow();
  });
});

describe('a call that leaves out every arg', () => {
  const script = `
    @one = (i Integer = 1) -> { return i }
    @two = (i Integer = 1, t Text = "x") -> { return t }
    @withNamed = (i Integer = 1, n: Text = "x") -> { return n }
    @onlyNamed = (i: Integer = 1) -> { return i }
    @positionalRequired = (a Integer, i Integer = 1) -> { return i }
    @namedRequired = (i Integer = 1, n: Text) -> { return i }
    @listRequired = (l List, i Integer = 1) -> { return i }
    @required = (a Integer) -> { return a }

    @Box = *{
      @one = (i Integer = 1) -> { return i }
      @two = (i Integer = 1, t Text = "x") -> { return t }
      @withNamed = (i Integer = 1, n: Text = "x") -> { return n }
      @onlyNamed = (i: Integer = 1) -> { return i }
      @positionalRequired = (a Integer, i Integer = 1) -> { return i }
      @namedRequired = (i Integer = 1, n: Text) -> { return i }
      @listRequired = (l List, i Integer = 1) -> { return i }
      @required = (a Integer) -> { return a }
    }
  `;

  describe.each([
    ['one', [1], ['Integer']],
    ['two', ['x'], ['Text']],
    ['withNamed', ['x'], ['Text']],
    ['onlyNamed', [1], ['Integer']],
  ])('%s has nothing required', (op, re, tag) => {
    it('uses its defaults in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op, from: 'c' } },
        { output: { id: '1', re, 'ty': tag, to: 'c' } },
      );
    });
    it('uses its defaults in an instance', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
        { input: { id: '2', op, to: ':Box:1', from: 'c' } },
        { output: { id: '2', re, 'ty': tag, to: 'c', from: ':Box:1' } },
      );
    });
  });

  describe.each([
    ['positionalRequired'],
    ['namedRequired'],
    ['listRequired'],
    ['required'],
  ])('%s has something required', (op) => {
    it('answers unhandled in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op, from: 'c' } },
        { output: { id: '1', ex: { [op]: 'unhandled' }, to: 'c' } },
      );
    });
    it('answers unhandled in an instance', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
        { input: { id: '2', op, to: ':Box:1', from: 'c' } },
        { output: { id: '2', ex: { [op]: 'unhandled' }, to: 'c', from: ':Box:1' } },
      );
    });
  });

  describe('an optional param given an arg', () => {
    it('still answers unhandled for a wrong tag', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
        { input: { id: '2', op: [['x'], 'one'], 'ty': [['Text']], to: ':Box:1', from: 'c' } },
        { output: { id: '2', ex: { 'one': 'unhandled' }, to: 'c', from: ':Box:1' } },
        { input: { id: '3', op: [['x'], 'one'], 'ty': [['Text']], from: 'c' } },
        { output: { id: '3', ex: { 'one': 'unhandled' }, to: 'c' } },
      );
    });
    it('still asks for a schema with no tags', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
        { input: { id: '2', op: [[5], 'one'], to: ':Box:1', from: 'c' } },
        { output: { id: '2', ex: { 'one': 'schema_required' }, to: 'c', from: ':Box:1' } },
        { input: { id: '3', op: [[5], 'one'], from: 'c' } },
        { output: { id: '3', ex: { 'one': 'schema_required' }, to: 'c' } },
      );
    });
    it('still takes a right tag', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
        { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
        { input: { id: '2', op: [[5], 'one'], 'ty': [['Integer']], to: ':Box:1', from: 'c' } },
        { output: { id: '2', re: [5], 'ty': ['Integer'], to: 'c', from: ':Box:1' } },
        { input: { id: '3', op: [[5], 'one'], 'ty': [['Integer']], from: 'c' } },
        { output: { id: '3', re: [5], 'ty': ['Integer'], to: 'c' } },
      );
    });
  });
});

// A call's args are checked against its function's params, whatever the function's name and
// however it's called: by name, `@` and `#` included, or through `self`.
describe('a call with args its function doesn\'t take', () => {
  it('to a function with no params', () => {
    expect(() => compileSource(`
      who = () -> { return "x" }
      @g = { x Text = who("c"); return x }
    `)).toThrow("'who()' call doesn't match any function signature: <>. Got 1 positional.");
  });

  it('through self', () => {
    expect(() => compileSource(`
      who = () -> { return "x" }
      @g = { x Text = self.who("c"); return x }
    `)).toThrow("'who()' call doesn't match any function signature: <>. Got 1 positional.");
  });

  it('to a public function', () => {
    expect(() => compileSource(`
      @who = (a Text) -> { return a }
      @g = { x Text = @who("c", "d"); return x }
    `)).toThrow("'@who()' call doesn't match any function signature: <Text>. Got 2 positional.");
  });

  it('to a private function', () => {
    expect(() => compileSource(`
      #who = (a Text) -> { return a }
      @g = { x Text = #who("c", "d"); return x }
    `)).toThrow("'#who()' call doesn't match any function signature: <Text>. Got 2 positional.");
  });
});
