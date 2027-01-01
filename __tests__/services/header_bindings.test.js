import { extract, compile } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A `use` entry is a binding, `target = source`: the target is a local name
// (typed or not), or a destructure (`:div`, `key: local`); the source is a
// `::` path the host resolves, its shape claimed with `as`. A lone source binds
// its last segment. See notes/use-as-binding-2026-11-18.md.
//
// An inline definition (`as { … }` or `as ( … ) -> *{ … }`) is the file's
// statement of what it needs: the compiler checks calls against it and never
// consults the remote's document. A mismatch with the real service fails at runtime.
// ═══════════════════════════════════════════════════════════════════════════════

describe('use bindings — forms', () => {

  it('an untyped binding takes its type from the remote document', () => {
    const src = `
      use S = Store
      @go. = { S.ping... }
    `;
    expect(() => compile(extract(src).ast, { remotes: [{ path: 'Store', service: { public: { 'ping.': ['=f', { writes: true }] } } }] }))
      .not.toThrow();
  });

});

describe('inline definition wins over the remote document', () => {
  const remotes = [{ path: '/db', service: { public: { 'put.': ['=f', { args: { key: 'Text', value: 'Text' }, writes: true }] } } }];

  it('a declared method compiles even when the remote lacks it', () => {
    expect(() => compile(extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      @go = { :value Text = DB.get(key: "a"); return :value }
    `).ast, { remotes })).not.toThrow();
  });

  it('an inline constructor profile wins too', () => {
    const src = `
      use Lib = "./lib" as (a: Integer) -> *{ ping. () => . }
      l = Lib(a: 1)
      @go. = { l.ping... }
    `;
    const libRemotes = [{ path: './lib', params: '(\n  Text\n)', service: { public: { 'pong.': ['=f', { writes: true }] } } }];
    expect(() => compile(extract(src).ast, { remotes: libRemotes })).not.toThrow();
  });

  it('with no inline definition, the remote document is used', () => {
    const src = `
      use DB = "/db"
      @go. = { DB.put(key: "a", value: "b")... }
    `;
    expect(() => compile(extract(src).ast, { remotes })).not.toThrow();
  });
});
