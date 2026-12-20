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
    end @multInline

    @multOpen = (
      a Integer
      b Integer
    ) -->
      x Integer = a * b
      return
        x
    end @multOpen

    @keyMapped = (
      outer: inner Text
    ) -->
      return (result: inner)
    end @keyMapped

    @mixed = (
      a Integer
      b Integer
      message: Text
    ) -->
      result Integer = a + b
      return
        result
        comment: message
    end @mixed

    \ optional arguments — positional
    \ typed positional with default

    @posTyped = (
      a Integer
      b Integer = 0
    ) -->
      result Integer = a + b
      return (result)
    end @posTyped

    \ inferred positional (no type annotation)

    @posInferred = (
      a Integer
      b=100
    ) -->
      result Integer = a + b
      return (result)
    end @posInferred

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
    end @namedTyped

    \ named, no type, = value

    @namedInferred = (
      a: Text
      b: = "default"
    ) -->
      return result: a + " " + b
    end @namedInferred

    \ optional arguments — mixed
    @mixedOpt = (
      a Integer
      b: Integer = 99
    ) -->
      result Integer = a + b
      return (result)
    end @mixedOpt

    \ optional arguments — lineal function
    combine = (
      a Integer
      b=1000
    ) -->
      result Integer = a + b
      return result: result
    end combine
  `;

  it('arguments — positional args — explicit inline', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { multInline: [3, 5] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 15, to: 'c' } },
    );
  });

  it('arguments — positional args — lineal form', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { multOpen: [3, 5] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', 'ty': 'Integer', re: 15, to: 'c' } },
    );
  });

  it('arguments — key-mapped arg — outer: inner Text', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { keyMapped: { outer: 'hello' } }, 'ty': { outer: 'Text' }, fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } },
    );
  });

  it('arguments — mixed positional + named args', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { mixed: [1, 2, { message: 'add this' }] }, 'ty': ['Integer', 'Integer', { message: 'Text' }], fr: 'c' } },
      { output: { id: '4', 'ty': ['Integer', { comment: 'Text' }], re: [3, { comment: 'add this' }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — positional
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — positional — typed — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { posTyped: [3, 7] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 10, to: 'c' } },
    );
  });

  it('optional arguments — positional — typed — optional omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { posTyped: 3 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '2', 'ty': 'Integer', re: 3, to: 'c' } },
    );
  });

  it('optional arguments — positional — inferred — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { posInferred: [3, 7] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', 'ty': 'Integer', re: 10, to: 'c' } },
    );
  });

  it('optional arguments — positional — inferred — optional omitted, default 100 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { posInferred: 3 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '4', 'ty': 'Integer', re: 103, to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { posDelimited: [10, 20] }, 'ty': ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '5', 'ty': 'Integer', re: 30, to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited — optional omitted, default 5 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: { posDelimited: 10 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '6', 'ty': 'Integer', re: 15, to: 'c' } },
    );
  });

  it('optional arguments — positional — delimited inferred — optional omitted, default 50 fills in', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: { posInferredDelimited: 10 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '7', 'ty': 'Integer', re: 60, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — named
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — named — typed — both named args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { namedTyped: { a: 'hey', b: 'there' } }, 'ty': { a: 'Text', b: 'Text' }, fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hey there' }, to: 'c' } },
    );
  });

  it('optional arguments — named — typed — optional named omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { namedTyped: { a: 'hello' } }, 'ty': { a: 'Text' }, fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } },
    );
  });

  it('optional arguments — named — inferred — both named args provided', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { namedInferred: { a: 'hey', b: 'there' } }, 'ty': { a: 'Text', b: 'Text' }, fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hey there' }, to: 'c' } },
    );
  });

  it('optional arguments — named — inferred — optional named omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { namedInferred: { a: 'hello' } }, 'ty': { a: 'Text' }, fr: 'c' } },
      { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'hello default' }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — mixed positional + named
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — mixed — positional + named both provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixedOpt: [10, { b: 5 }] }, 'ty': ['Integer', { b: 'Integer' }], fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 15, to: 'c' } },
    );
  });

  it('optional arguments — mixed — named optional omitted, default fills in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { mixedOpt: 10 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '2', 'ty': 'Integer', re: 109, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Optional arguments — lineal function form
  // ═══════════════════════════════════════════════════════════════════════════════

  it('optional arguments — lineal function — lineal fn — both args provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~combine': [5, 2] }, ty: ['Integer', 'Integer'] }, fr: 't' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 't' } },
    );
  });

  it('optional arguments — lineal function — lineal fn — optional uses default 1000', async () => {
    await expectBehavior(script,
      { input: { id: '2', test: { op: { '~combine': 5 }, ty: 'Integer' }, fr: 't' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 1005 }, to: 't' } },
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
      end @bad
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
      end @ok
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
      end @ok
    `)).not.toThrow();
  });

  it('named with default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a: Text
        b: Text = "x"
      ) -->
        return result: a
      end @ok
    `)).not.toThrow();
  });

  it('named shorthand default compiles', () => {
    expect(() => compileSource(`
      @ok = (
        a: Text
        b: = "x"
      ) -->
        return result: a
      end @ok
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

    @Box = () -> *{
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
    ['one', 1, 'Integer'],
    ['two', 'x', 'Text'],
    ['withNamed', 'x', 'Text'],
    ['onlyNamed', 1, 'Integer'],
  ])('%s has nothing required', (op, re, tag) => {
    it('uses its defaults in a file handler', async () => {
      await expectBehavior(script,
        { input: { id: '1', op, fr: 'c' } },
        { output: { id: '1', re, 'ty': tag, to: 'c' } },
      );
    });
    it('uses its defaults in an instance', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op, to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re, 'ty': tag, to: 'c', fr: ':Box:1' } },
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
        { input: { id: '1', op, fr: 'c' } },
        { output: { id: '1', ex: { [op]: 'unhandled' }, to: 'c' } },
      );
    });
    it('answers unhandled in an instance', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op, to: ':Box:1', fr: 'c' } },
        { output: { id: '2', ex: { [op]: 'unhandled' }, to: 'c', fr: ':Box:1' } },
      );
    });
  });

  describe('an optional param given an arg', () => {
    it('still answers unhandled for a wrong tag', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { one: 'x' }, 'ty': 'Text', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', ex: { 'one': 'unhandled' }, to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { one: 'x' }, 'ty': 'Text', fr: 'c' } },
        { output: { id: '3', ex: { 'one': 'unhandled' }, to: 'c' } },
      );
    });
    it('still asks for a schema with no tags', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { one: 5 }, to: ':Box:1', fr: 'c' } },
        { output: { id: '2', ex: { 'one': 'schema_required' }, to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { one: 5 }, fr: 'c' } },
        { output: { id: '3', ex: { 'one': 'schema_required' }, to: 'c' } },
      );
    });
    it('still takes a right tag', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
        { output: { id: '1', re: '#<:Box:1>', 'ty': ':Box', to: 'c', fr: ':Box' } },
        { input: { id: '2', op: { one: 5 }, 'ty': 'Integer', to: ':Box:1', fr: 'c' } },
        { output: { id: '2', re: 5, 'ty': 'Integer', to: 'c', fr: ':Box:1' } },
        { input: { id: '3', op: { one: 5 }, 'ty': 'Integer', fr: 'c' } },
        { output: { id: '3', re: 5, 'ty': 'Integer', to: 'c' } },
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
    `)).toThrow("'who()' call doesn't match any function signature: (). Got 1 positional.");
  });

  it('through self', () => {
    expect(() => compileSource(`
      who = () -> { return "x" }
      @g = { x Text = self.who("c"); return x }
    `)).toThrow("'who()' call doesn't match any function signature: (). Got 1 positional.");
  });

  it('to a public function', () => {
    expect(() => compileSource(`
      @who = (a Text) -> { return a }
      @g = { x Text = @who("c", "d"); return x }
    `)).toThrow("'@who()' call doesn't match any function signature: (Text). Got 2 positional.");
  });

  it('to a private function', () => {
    expect(() => compileSource(`
      #who = (a Text) -> { return a }
      @g = { x Text = #who("c", "d"); return x }
    `)).toThrow("'#who()' call doesn't match any function signature: (Text). Got 2 positional.");
  });
});

// A call is checked against its function's params wherever it stands: a body's own function's
// call, and one that is a lambda's whole value.
describe("a call's args checked against its params — compile errors", () => {
  it("a local function's", () => {
    expect(() => compileSource(`
      @r = {
        apply = (n Integer) -> n
        return apply("x")
      }
    `)).toThrow("'apply()' positional arg 1: 'Text' is not assignable to 'Integer'");
  });

  it("a local function's, by its arity", () => {
    expect(() => compileSource(`
      @r = {
        apply = (n Integer) -> n
        return apply(1, 2)
      }
    `)).toThrow("'apply()' call doesn't match any function signature: (Integer). Got 2 positional.");
  });

  it("one that is a lambda's value", () => {
    expect(() => compileSource(`
      apply = (n Integer) -> n
      @r = {
        g = () -> apply("x")
        return g()
      }
    `)).toThrow("'apply()' positional arg 1: 'Text' is not assignable to 'Integer'");
  });

  it("a local function's, in a lambda's value", () => {
    expect(() => compileSource(`
      @r = {
        apply = (n Integer) -> n
        g = () -> apply("x")
        return g()
      }
    `)).toThrow("'apply()' positional arg 1: 'Text' is not assignable to 'Integer'");
  });

  it("a param of the name isn't the file's function", () => {
    expect(() => compileSource(`
      apply = (n Integer) -> n
      @r = (apply Text) -> apply
    `)).not.toThrow();
  });
});
