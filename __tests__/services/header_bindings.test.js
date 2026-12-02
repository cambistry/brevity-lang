import { extract, compile } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A `use` entry is a binding, `target = source`: the target is a local name
// (typed or not), or a destructure (`:div`, `key: local`); the source is a
// `::` path the host resolves, its shape claimed with `as`. A lone source binds
// its last segment. See notes/use-as-binding-2026-11-18.md.
//
// An inline definition (`as { … }` or `as *( … ) -> { … }`) is the file's
// statement of what it needs: the compiler checks calls against it and never
// consults the remote's document. A mismatch with the real service fails at runtime.
// ═══════════════════════════════════════════════════════════════════════════════

describe('use bindings — forms', () => {
  it('Name = "path" — service dependency bound as Name', () => {
    expect(extract(`
      use Svc = "./svc"
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'Svc', path: './svc' })]);
  });

  it('Name = "path" as { iface }, and as a constructor profile', () => {
    expect(extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      @go = () -> 1
    `).ast.dependencies[0])
      .toEqual(expect.objectContaining({ name: 'DB', interface: '{\n  get (key: Text) -> (value: Text)\n}' }));
    expect(extract(`
      use Lib = "./lib" as *(a: Integer) -> { ping. () => . }
      @go = () -> 1
    `).ast.dependencies[0])
      .toEqual(expect.objectContaining({ name: 'Lib', constructorParams: [{ name: 'a', typeEnc: 'Integer', positional: false }] }));
  });

  it(':member = Source, Source::member and member = Source::member are one binding', () => {
    expect(extract(`
      use HTML::div
      @go = () -> 1
    `).ast.dependencies).toEqual(extract(`
      use :div = HTML
      @go = () -> 1
    `).ast.dependencies);
    expect(extract(`
      use div = HTML::div
      @go = () -> 1
    `).ast.dependencies).toEqual(extract(`
      use :div = HTML
      @go = () -> 1
    `).ast.dependencies);
    expect(extract(`
      use :div = "./dom"
      @go = () -> 1
    `).ast.dependencies).toEqual(extract(`
      use (:div) = "./dom"
      @go = () -> 1
    `).ast.dependencies);
  });

  it('S = Shapes — a bare source with a binding', () => {
    expect(extract(`
      use S = Shapes
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'S', path: 'Shapes' })]);
  });

  it('a typed binding is a value supplied at construction', () => {
    const { ast } = extract(`
      use limit Integer = limit
      use n Integer = size
      @go = () -> limit
    `);
    expect(ast.dependencies).toEqual([
      expect.objectContaining({ type: 'FileParam', name: 'limit', paramTypeEnc: 'Integer' }),
      expect.objectContaining({ type: 'FileParam', key: 'size', name: 'n', paramTypeEnc: 'Integer' }),
    ]);
  });

  it('an untyped binding is a dependency resolved by its source: Html = HTML', () => {
    expect(extract(`
      use Html = HTML
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'Html', path: 'HTML' })]);
  });

  it('an untyped binding is a dependency resolved by its source: Svc = "./svc"', () => {
    expect(extract(`
      use Svc = "./svc"
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'Svc', path: './svc' })]);
  });

  it('an untyped binding is a dependency resolved by its source: n = limit', () => {
    expect(extract(`
      use n = limit
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'n', path: 'limit' })]);
  });

  it('an untyped binding is a dependency resolved by its source: limit', () => {
    expect(extract(`
      use limit
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'limit', path: 'limit' })]);
  });

  it('an untyped binding with no remote document is a compile error', () => {
    expect(() => compile(extract(`
      use Html = HTML
      @go = () -> 1
    `).ast))
      .toThrow(/'HTML' \(bound as 'Html'\) has no type/);
  });

  it('an untyped binding takes its type from the remote document', () => {
    const src = `
      use S = Store
      @go. = { S.ping... }
    `;
    expect(() => compile(extract(src).ast, { remotes: [{ path: 'Store', service: { public: { 'ping.': [{ writes: true }] } } }] }))
      .not.toThrow();
  });

  it('a lone name — the whole thing under its own name', () => {
    expect(extract(`
      use HTML
      @go = () -> 1
    `).ast.dependencies).toEqual([expect.objectContaining({ name: 'HTML', path: 'HTML' })]);
  });

});

describe('inline definition wins over the remote document', () => {
  const remotes = [{ path: '/db', service: { public: { 'put.': [{ args: [{ key: 'Text', value: 'Text' }], writes: true }] } } }];

  it('a declared method compiles even when the remote lacks it', () => {
    expect(() => compile(extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      @go = { :value Text = DB.get(key: "a"); return :value }
    `).ast, { remotes })).not.toThrow();
  });

  it('an undeclared method is an error even when the remote has it', () => {
    expect(() => compile(extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      @go. = { DB.put(key: "a", value: "b")... }
    `).ast, { remotes })).toThrow(/'DB' has no function 'put\.'/);
  });

  it('an inline constructor profile wins too', () => {
    const src = `
      use Lib = "./lib" as *(a: Integer) -> { ping. () => . }
      l = Lib(a: 1)
      @go. = { l.ping... }
    `;
    const libRemotes = [{ path: './lib', params: '(\n  Text\n)', service: { public: { 'pong.': [{ writes: true }] } } }];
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
