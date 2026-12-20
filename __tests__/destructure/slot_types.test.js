import { compileSource, expectBehavior } from '../helpers.js';

// A destructure is a bind like any other: each name takes its slot's type
// (notes/every-name-is-typed-2026-12-08.md), so a reply of the names goes out typed.
describe('a destructure\'s names take their slots\' types', () => {
  const script = `
    Box = (n Integer) -> *{
      @get = () -> result: n
      @both = () -> { return n, "box" }
      @mixed = () -> { return n, label: "box" }
      @two = () -> { return n, n + 1, label: "box" }
    }
    mixedFn = () -> { return 1, label: "box" }
    pair = (s Anything) : (Text, Integer) -> { s as Text, 2 }

    @instance = {
      b = Box(1)
      :result = b.get()
      n, label = b.both()
      return :result, :n, :label
    }

    @mixed = {
      b = Box(1)
      n, :label = b.mixed()
      return :n, :label
    }
    fb = Box(2)
    @mixedFile = {
      n, :label = fb.mixed()
      return :n, :label
    }

    @positional = {
      b = Box(1)
      (n) = b.mixed()
      x, y = b.two()
      return :n, :x, :y
    }
    @positionalFile = {
      (n) = fb.mixed()
      return :n
    }
    @positionalFn = {
      (n) = mixedFn()
      return :n
    }
    @positionalLambda = {
      b = Box(1)
      f = () -> {
        (n) = b.mixed()
        return n
      }
      return f()
    }

    @declared = {
      x, y = pair("a")
      return :x, :y
    }
  `;

  it('a call on an instance, by its class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'instance', fr: 'c' } },
      { output: { id: '1', re: { result: 1, n: 1, label: 'box' }, ty: { result: 'Integer', n: 'Integer', label: 'Text' }, to: 'c' } },
    );
  });

  it('a call on an instance replying a positional and a named value, held in a body and at file level', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'mixed', fr: 'c' } },
      { output: { id: '3', re: { n: 1, label: 'box' }, ty: { n: 'Integer', label: 'Text' }, to: 'c' } },
      { input: { id: '4', op: 'mixedFile', fr: 'c' } },
      { output: { id: '4', re: { n: 2, label: 'box' }, ty: { n: 'Integer', label: 'Text' }, to: 'c' } },
    );
  });

  it('positionals only, of a reply with a named part: its named values left, in a body, at file level, of a function, in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'positional', fr: 'c' } },
      { output: { id: '5', re: { n: 1, x: 1, y: 2 }, ty: { n: 'Integer', x: 'Integer', y: 'Integer' }, to: 'c' } },
      { input: { id: '6', op: 'positionalFile', fr: 'c' } },
      { output: { id: '6', re: { n: 2 }, ty: { n: 'Integer' }, to: 'c' } },
      { input: { id: '7', op: 'positionalFn', fr: 'c' } },
      { output: { id: '7', re: { n: 1 }, ty: { n: 'Integer' }, to: 'c' } },
      { input: { id: '8', op: 'positionalLambda', fr: 'c' } },
      { output: { id: '8', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a function that declares its reply\'s shape', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'declared', fr: 'c' } },
      { output: { id: '2', re: { x: 'a', y: 2 }, ty: { x: 'Text', y: 'Integer' }, to: 'c' } },
    );
  });
});

describe('a destructure\'s name no slot types — compile errors', () => {
  it('a call of a function value of no known reply', () => {
    expect(() => compileSource(`
      run = (h Function) -> {
        a, b = h()
        return a
      }
    `)).toThrow("'a' needs a type: nothing gives its slot one. Write it: 'a T'");
  });

  it('at file level, named as written', () => {
    expect(() => compileSource(`
      h = (x Anything) -> x
      r = h(1)
      a, b = r
      @g = () -> a
    `)).toThrow("'b' needs a type: nothing gives its slot one. Write it: 'b T'");
  });
});

// A name typed once every call is (a destructured item, a `sub` handler's param, an `over`
// lambda's param) is checked where it's bound with a type, as one typed in the body is.
describe('a typed bind of a name typed once calls are — compile errors', () => {
  it('a destructured item', () => {
    expect(() => compileSource(`
      Box = (n Integer) -> *{ @get = () -> result: n }
      @go = {
        b = Box(1)
        :result = b.get()
        t Text = result
        return t
      }
    `)).toThrow("Cannot bind 't Text' to 'result', which is Integer");
  });

  it('a sub handler\'s param, on an instance\'s function', () => {
    expect(() => compileSource(`
      C = () -> *{
        @body *Integer = 0
        @pub = { @body * 2 }
      }
      c = C()
      last *Text = ""
      @watch. = { sub c.pub, (v) -> {
        t Text = v
        last <- t
      } }
    `)).toThrow("Cannot bind 't Text' to 'v', which is Integer");
  });

  it('an over lambda\'s param, of a call\'s List', () => {
    expect(() => compileSource(`
      nums = () -> { return [1, 2] }
      @go = {
        r List[Text] = over(nums()) (x) -> {
          t Text = x
          t
        }
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });

  it('each of its own type compiles', () => {
    expect(() => compileSource(`
      Box = (n Integer) -> *{ @get = () -> result: n }
      C = () -> *{
        @body *Integer = 0
        @pub = { @body * 2 }
      }
      c = C()
      last *Integer = 0
      nums = () -> { return [1, 2] }
      @go = {
        b = Box(1)
        :result = b.get()
        t Integer = result
        return t
      }
      @watch. = { sub c.pub, (v) -> {
        t Integer = v
        last <- t
      } }
      @each = {
        r List[Integer] = over(nums()) (x) -> {
          t Integer = x
          t
        }
        return r
      }
    `)).not.toThrow();
  });
});
