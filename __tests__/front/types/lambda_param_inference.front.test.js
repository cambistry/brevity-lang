import { compileTree } from '../helpers.js';

const WIDGET = {
  types: {
    ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }],
    ':Panel': [{ 'onpress.': ['%f', { args: [{ s: ':Signal' }], writes: true }], label: 'Text' }],
  },
};

const remotes = [{ path: 'Widget', service: WIDGET }];

const WIDGET_M = {
  public: {
    'watch.': [{ args: [{ on: ['%f', { args: [{ s: ':Signal' }], writes: true }] }], writes: true }],
  },
  types: { ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }] },
};

const remotesM = [{ path: 'Widget', service: WIDGET_M }];

describe('lambda param inference — C1 local type callback field', () => {
  it('rejects a field the inferred type does not declare', () => {
    expect(() => compileTree(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s) -> { bad: Integer = s.bogus . }, label: "x")
    `)).toThrow(/has no field 'bogus'/);
  });

  it('the arrow+block spelling infers the same way', () => {
    expect(() => compileTree(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s) -> { bad: Integer = s.bogus . }, label: "x")
    `)).toThrow(/has no field 'bogus'/);
  });

  it('rejects invoking a plain value field as a reference inside the lambda', () => {
    expect(() => compileTree(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s) -> { s.code! . }, label: "x")
    `)).toThrow(/not a (reference|function|callable)|cannot be invoked/i);
  });
});

describe('lambda param inference — C2 service-hosted type callback field', () => {
  it('rejects a field the service type does not declare (scoped decl is consulted)', () => {
    expect(() => compileTree(`
      use :Panel = "Widget"
      @make = () -> p: Panel(onpress.: (s) -> { s.bogus! }, label: "x")
    `, { remotes })).toThrow(/has no field 'bogus'/);
  });

  it('an inferred lambda does not make the bare name nameable for a sibling explicit annotation', () => {
    // @a infers `Signal` implicitly; that must NOT let @b name `Signal`
    // explicitly without an import — the implicit import is inference-only.
    expect(() => compileTree(`
      use :Panel = "Widget"
      @a = () -> p: Panel(onpress.: (s) -> { s.dismiss... }, label: "x")
      @b = () -> q: Panel(onpress.: (s: Signal) -> { s.dismiss... }, label: "y")
    `, { remotes })).toThrow(/not declared or imported/);
  });
});

describe('lambda param inference — C2 explicit annotation requires explicit import', () => {
  it('rejects an explicit bare type name that is not imported', () => {
    expect(() => compileTree(`
      use :Panel = "Widget"
      @make = () -> p: Panel(onpress.: (s: Signal) -> { s.dismiss... }, label: "x")
    `, { remotes })).toThrow(/not declared or imported/);
  });
});

describe('lambda param inference — C3 service method callback param', () => {
  it('rejects a field the service type does not declare', () => {
    expect(() => compileTree(`
      use Widget
      @go. = { Widget.watch(on: (s) -> { s.bogus! })... }
    `, { remotes: remotesM })).toThrow(/has no field 'bogus'/);
  });

  it('infers through an instance-typed receiver (w: Widget)', () => {
    expect(() => compileTree(`
      use Widget
      @go. = (w: Widget) -> { w.watch(on: (s) -> { s.bogus! })... }
    `, { remotes: remotesM })).toThrow(/has no field 'bogus'/);
  });

  it('rejects an explicit bare type name that is not imported', () => {
    expect(() => compileTree(`
      use Widget
      @go. = { Widget.watch(on: (s: Signal) -> { s.dismiss... })... }
    `, { remotes: remotesM })).toThrow(/not declared or imported/);
  });
});

// A lambda written where it's passed takes its params' types from there: the receiving
// function defines the interface (notes/every-name-is-typed-2026-12-08.md). Where nothing
// gives one, the param is refused.
describe('lambda param inference — where it is passed', () => {
  it('a `sub` handler takes what its function replies', () => {
    expect(() => compileTree(`
      body *Integer = 0
      seen *Text = ""
      #priv = { body + 1 }
      @go. = { sub #priv, (v) -> { seen <- v } }
    `)).toThrow("Cannot set 'seen *Text' to a value that is Integer");
  });

  it('a lambda passed to a param of a function type takes its args', () => {
    expect(() => compileTree(`
      apply = (n Integer, f (Integer) -> (Integer)) -> f(n)
      @go = {
        r Integer = apply(1, (x) -> {
          t Text = x
          1
        })
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });

  it('a lambda nothing passes a type is refused', () => {
    expect(() => compileTree(`
      @go = { fs List = [(a) -> a]; return 1 }
    `)).toThrow("Param 'a' of a lambda in '@go' needs a type: where it's passed gives none. Write it: 'a T', or 'a Anything'");
  });

  it('a `sub` handler of a function of several reply shapes is refused', () => {
    expect(() => compileTree(`
      seen *Integer = 0
      #two = (c Boolean) -> {
        if c { return 1, 2 }
        return 3
      }
      @go. = { sub #two(c: true), (v) -> { seen <- 1 } }
    `)).toThrow("Param 'v' of 'sub #two' in '@go.' needs a type");
  });
});
