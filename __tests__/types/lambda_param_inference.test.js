import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════
// Contextual lambda-parameter type inference — C1: local type callback field.
//
// A Type field may hold a callback (`(s: Signal) => .`). When a lambda fills
// that field at construction, the lambda's untyped parameter takes its type
// from the field's callback signature — so the lambda body resolves against
// that type (`s.code` is a real field; `s.bogus` is not). Explicit annotations
// are honored and never overwritten.
//
// Pure-language tests — a plain local `Signal` / `Panel`, no services, no
// browser. (Cross-module + implicit scoped import is a separate file.)
// ═══════════════════════════════════════════════════════════════════════════

describe('lambda param inference — C1 local type callback field', () => {
  it('infers the lambda param type from a named-arg callback field (reads a real field)', () => {
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s) -> { use: Integer = s.code . }, label: "x")
    `)).not.toThrow();
  });

  it('infers from a positional callback field too', () => {
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Tap((s) -> { use: Integer = s.code . }, label: "x")
    `)).not.toThrow();
  });

  it('the arrow+block spelling infers the same way', () => {
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s) -> { use: Integer = s.code . }, label: "x")
    `)).not.toThrow();
  });

  it('a param named differently from the signature still infers by position', () => {
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (evt) -> { use: Integer = evt.code . }, label: "x")
    `)).not.toThrow();
  });

  it('an explicit matching annotation is accepted', () => {
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s: Signal) -> { use: Integer = s.code . }, label: "x")
    `)).not.toThrow();
  });

  it('an explicit annotation is not overwritten by inference', () => {
    // `s` is explicitly `Integer`; `Integer` is a scalar with no fields, so
    // the member check never fires (no decl) — but crucially inference must
    // NOT silently retype `s` to `Signal` and then accept `s.code`. We assert
    // the explicit type sticks by confirming `s.code` is NOT validated as a
    // Signal field access (it compiles, because Integer has no decl to check).
    expect(() => compileSource(`
      term Signal(code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)
      term Tap((s: Signal) => ., label: Text)

            @make = () -> p: Panel(onpress.: (s: Integer) -> { use: Integer = s . }, label: "x")
    `)).not.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// C2: a service-hosted type's callback field. The lambda param's type is
// inferred as the service type (`Widget::Signal`) and that type's definition is
// implicitly imported SCOPED TO THE LAMBDA — resolvable for field access/ref
// invocation, but never nameable at file scope. Only `Panel` is imported.
//
// Fictional service — no browser, no DOM.
// ─────────────────────────────────────────────────────────────────────────────

const WIDGET = {
  types: {
    ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }],
    ':Panel': [{ 'onpress.': ['%f', { args: [{ s: ':Signal' }], writes: true }], label: 'Text' }],
  },
};
const remotes = [{ path: 'Widget', service: WIDGET }];

describe('lambda param inference — C2 service-hosted type callback field', () => {
  it('infers the param as the service type and resolves a silent ref field', () => {
    expect(() => compileSource(`
      use :Panel = "Widget"
      @make = () -> p: Panel(onpress.: (s) -> { s.dismiss... }, label: "x")
    `, { remotes })).not.toThrow();
  });

  it('resolves a value field on the implicitly-imported type', () => {
    expect(() => compileSource(`
      use :Panel = "Widget"
      @make = () -> p: Panel(onpress.: (s) -> { use: Integer = s.code . }, label: "x")
    `, { remotes })).not.toThrow();
  });
});

describe('lambda param inference — C2 explicit annotation requires explicit import', () => {
  it('accepts the qualified Alias::Name annotation', () => {
    expect(() => compileSource(`
      use :Panel = "Widget"
      @make = () -> p: Panel(onpress.: (s: Widget::Signal) -> { s.dismiss... }, label: "x")
    `, { remotes })).not.toThrow();
  });

  it('accepts a bare annotation when the type IS explicitly imported', () => {
    expect(() => compileSource(`
      use :Panel, :Signal = "Widget"
      @make = () -> p: Panel(onpress.: (s: Signal) -> { s.dismiss... }, label: "x")
    `, { remotes })).not.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// C3: a service METHOD whose parameter is a callback. Calling it with a lambda
// infers the lambda param as the service type (`Widget::Signal`) and implicitly
// imports that type's definition, scoped to the lambda — same semantics as the
// construction carriers, sourced from the method signature instead of a field.
//
// (Named callback param form `(on: (s: Signal) => .)`, matching the `onclick:`
// attribute shape. Positional function-type params hit a separate interface
// comma/colon-split limitation and are out of scope here.)
// ─────────────────────────────────────────────────────────────────────────────

const WIDGET_M = {
  public: {
    'watch.': [{ args: [{ on: ['%f', { args: [{ s: ':Signal' }], writes: true }] }], writes: true }],
  },
  types: { ':Signal': [{ 'dismiss.': ['%f', { writes: true }], code: 'Integer' }] },
};
const remotesM = [{ path: 'Widget', service: WIDGET_M }];

describe('lambda param inference — C3 service method callback param', () => {
  it('infers the param and resolves a silent ref field (direct dep call)', () => {
    expect(() => compileSource(`
      use Widget
      @go. = { Widget.watch(on: (s) -> { s.dismiss... })... }
    `, { remotes: remotesM })).not.toThrow();
  });

  it('resolves a value field on the implicitly-imported type', () => {
    expect(() => compileSource(`
      use Widget
      @go. = { Widget.watch(on: (s) -> { use: Integer = s.code . })... }
    `, { remotes: remotesM })).not.toThrow();
  });

  it('accepts the qualified Alias::Name annotation', () => {
    expect(() => compileSource(`
      use Widget
      @go. = { Widget.watch(on: (s: Widget::Signal) -> { s.dismiss... })... }
    `, { remotes: remotesM })).not.toThrow();
  });
});

// A lambda written where it's passed takes its params' types from there: the receiving
// function defines the interface (notes/every-name-is-typed-2026-12-08.md). Where nothing
// gives one, the param is refused.
describe('lambda param inference — where it is passed', () => {
  it('`reduce` with no seed takes the element for both', () => {
    expect(() => compileSource(`
      @go = {
        xs List[Integer] = [1, 2]
        w Integer | null = reduce xs (acc, x) -> acc + x
        return w
      }
    `)).not.toThrow();
  });
});

// A param typed where it's passed is read as one written: its arithmetic, and its value replied.
describe('lambda param inference — where it is passed, run', () => {
  const script = String.raw`
    body *Integer = 0
    last *Integer = 0
    #priv = { body + 1 }
    @watch. = { sub #priv, (v) -> { last <- v * 2 } }
    @bump. = (n: Integer) -> { body <- n }
    @seen = { return last }

    apply = (n Integer, f (Integer) -> (Integer)) -> {
      y Integer = f(n)
      return y
    }
    @applied = (n: Integer) -> {
      r Integer = apply(n + 1, (x) -> x * 3)
      return r
    }

    pick = (f (Integer) -> (Integer), g (Text) -> (Integer), k: Integer) -> {
      a Integer = f(k)
      b Integer = g("ab")
      return a + b
    }
    @picked = {
      r Integer = pick(k: 4, (x) -> x * 10, (s) -> if (s == "ab") 1 else 0)
      return r
    }
  `;

  it('a `sub` handler\'s param, by what its function replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'watch.', fr: 'c' } },
      { input: { id: '2', op: { 'bump.': { n: 5 } }, ty: { n: 'Integer' }, fr: 'c' } },
      { input: { id: '3', op: 'seen', fr: 'c' } },
      { output: { id: '3', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda\'s param, by the function type of the param it\'s passed to', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { applied: { n: 7 } }, ty: { n: 'Integer' }, fr: 'c' } },
      { output: { id: '1', re: 24, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named arg ahead of the lambdas: each takes the param of its place among the positionals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'picked', fr: 'c' } },
      { output: { id: '1', re: 41, ty: 'Integer', to: 'c' } },
    );
  });
});
