import { compileTree } from '../helpers.js';

// ── Type reference fields: a field name is never bang-suffixed, so any `!` at
//    the call site is spurious. (This was the hole: the bang was silently
//    stripped and the call resolved to the no-bang field.)
describe('bang enforcement — type reference fields', () => {
  it('rejects a spurious bang on a silent reference field', () => {
    expect(() => compileTree(`
      term Signal(dismiss.: () => ., code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)

            @h. = (s: Signal) -> { s.dismiss! }
    `)).toThrow(/declared without '!'|invoke it as '\.dismiss'/);
  });

  it('rejects a bang on a value field (a value is not a function)', () => {
    expect(() => compileTree(`
      term Signal(dismiss.: () => ., code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)

            @h. = (s: Signal) -> { s.code! }
    `)).toThrow(/is a value, not a function|cannot be invoked with '!'/);
  });

  it('rejects a spurious bang on a callback field invoked with args', () => {
    expect(() => compileTree(`
      term Signal(dismiss.: () => ., code: Integer)
      term Panel(onpress.: (s: Signal) => ., label: Text)

            @h. = (sig: Signal) -> { p = Panel(onpress.: (s) -> { s.dismiss... }, label: "x"); p.onpress!(sig) }
    `)).toThrow(/declared without '!'/);
  });
});

// ── Service / interface methods: the method name keeps its bang, so the call's
//    bang-ness must match the declared name — both directions.
describe('bang enforcement — interface methods (bidirectional)', () => {
  const WIDGET = {
    public: {
      'watch.': ['=f', { args: { on: ['=f', { args: { s: ':Signal' }, writes: true }] }, writes: true }],
      'poke!': ['=f', { re: ':*', writes: true }],
    },
    types: { ':Signal': { 'dismiss.': ['=f', { writes: true }], code: 'Integer' } },
  };

  const remotes = [{ path: 'Widget', service: WIDGET }];

  it('rejects a spurious bang on a no-bang method', () => {
    expect(() => compileTree(`
      use Widget
      @go. = { Widget.watch!(on: (s) -> { s.dismiss... })... }
    `, { remotes }))
      .toThrow(/has no function 'watch!'/);
  });

  it('rejects a bang method called without its bang (distinct member)', () => {
    expect(() => compileTree(`
      use Widget
      @go. = { Widget.poke() }
    `, { remotes }))
      .toThrow(/has no function 'poke'/);
  });
});

// ── Class methods: a spurious bang resolves to a distinct, undeclared method.
describe('bang enforcement — class methods', () => {
  it('rejects a spurious bang on a class method', () => {
    expect(() => compileTree(`
      Box = (v Integer) -> *{ @get = () -> r: v }
      @h. = { b = Box(1); r: Integer = b.get!() }
    `)).toThrow(/has no method 'get!'/);
  });
});
