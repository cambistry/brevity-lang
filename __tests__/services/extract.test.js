import { extract, compile } from '../../index.js';

// ── Basic extraction ─────────────────────────────────────────────────────────

describe('extract — basic', () => {
  it('returns ast and interface', () => {
    const result = extract('@ping = () -> 1\n');
    expect(result).toHaveProperty('ast');
    expect(result).toHaveProperty('interface');
  });

  it('interface separates file-level params from service', () => {
    const { interface: iface } = extract('@ping = () -> 1\n');
    expect(iface.params).toBe('()');
    expect(iface.service).toEqual({ public: { ping: [{ re: ['Integer'], writes: false }] } });
  });
});

// ── File-level params rendering ──────────────────────────────────────────────
//
// The file-actor's construction-time inputs are rendered into `iface.params`
// in declaration order, as `( … )`: the caller-facing side of the header.
//
//   "path": { iface }              — service dependency, inline interface
//   "path": *(…) -> { iface }      — class dependency, inline profile
//   "path": #                      — class dependency, profile from the remote
//   "path":                        — dependency, type from the remote
//   "name": Type                   — named scalar param
//   Type                           — positional scalar param
//
// Bindings are private and not surfaced: a dependency's alias or destructure,
// a positional param's name, a renamed param's local. Every named key is
// quoted (keys are paths); a positional entry is only its type.

describe('extract — params rendering', () => {
  it('service DI with inline iface renders as compact form', () => {
    const { interface: iface } = extract(`
      use DB = "/db" as { lookup (key: Text) -> (value: Text) }

      @go = (key: Text) -> {
        :value Text = DB.lookup(:key)
        return :value
      }
    `);
    expect(iface.params).toBe('(\n  "/db": {\n    lookup (key: Text) -> (value: Text)\n  }\n)');
  });

  it('bare service DI renders as key: with no type', () => {
    const { interface: iface } = extract(`
      use DB = "/db"
    `);
    expect(iface.params).toBe('(\n  "/db":\n)');
  });

  it('class DI with an inline profile renders the profile', () => {
    const { interface: iface } = extract(`
      use Thing = "./thing" as *(a: Integer) -> { get () -> (value: Integer) }

      t = Thing(a: 5)

      @go = { :value Integer = t.get(); return :value }
    `);
    expect(iface.params).toBe('(\n  "./thing": *(a: Integer) -> {\n    get () -> (value: Integer)\n  }\n)');
  });

  it('an unclaimed dependency renders with no type — its type is its document', () => {
    const { interface: iface } = extract(`
      use Thing = "./thing"
    `);
    expect(iface.params).toBe('(\n  "./thing":\n)');
  });

  it('named scalar param renders as "name": Type', () => {
    const { interface: iface } = extract(`
      *(
        value: Integer
      ) -->
      @get = () -> value
    `);
    expect(iface.params).toBe('(\n  "value": Integer\n)');
  });

  it('multiple named scalar params render in order', () => {
    const { interface: iface } = extract(`
      *(
        name: Text
        count: Integer
      ) -->
      @greet = () -> greeting: name as Text
    `);
    expect(iface.params).toBe('(\n  "name": Text\n  "count": Integer\n)');
  });

  it('positional scalar param renders as bare Type (binding name dropped)', () => {
    const { interface: iface } = extract(`
      *(
        t Text
        n Integer
      ) -->
    `);
    expect(iface.params).toBe('(\n  Text\n  Integer\n)');
  });

  it('mixed positional and named scalar params preserve order', () => {
    const { interface: iface } = extract(`
      *(
        t Text
        limit: Integer
      ) -->
    `);
    expect(iface.params).toBe('(\n  Text\n  "limit": Integer\n)');
  });

  it('a dependency key is always quoted', () => {
    const { interface: iface } = extract(`
      use App = "./my-app"
    `);
    expect(iface.params).toBe('(\n  "./my-app":\n)');
  });

  it('dependencies and named params mixed, declaration order preserved', () => {
    const { interface: iface } = extract(`
      use DB = "/db"
      use value Integer = value
      use Thing = "./thing"
    `);
    expect(iface.params).toBe(
      '(\n  "/db":\n  "value": Integer\n  "./thing":\n)',
    );
  });

  it('does not surface the local alias (DB) in params', () => {
    const { interface: iface } = extract(`
      use DB = "/db"
    `);
    expect(iface.params).not.toContain('DB');
  });

  it('a renamed named param surfaces its key, not its local', () => {
    const { interface: iface } = extract(`
      *(
        limit: n Integer
      ) -->
      @get = () -> n
    `);
    expect(iface.params).toBe('(\n  "limit": Integer\n)');
  });

  it('a bare-identifier key is quoted too; its destructure is not surfaced', () => {
    const { interface: iface } = extract(`
      use :div, :span = HTML
      use Shapes::Box
    `);
    expect(iface.params).toBe('(\n  "HTML":\n  "Shapes":\n)');
  });
});

// ── Basic extraction, continued ──────────────────────────────────────────────

describe('extract — basic (continued)', () => {
  it('interface matches public function signatures', () => {
    const { interface: iface } = extract(`
      @greet = (name: Text) -> greeting: "hi"
    `);
    expect(iface.service).toEqual({
      public: { greet: [{ args: [{ name: 'Text' }], re: [{ greeting: 'Text' }], writes: false }] },
    });
  });

  it('class appears in interface', () => {
    const { interface: iface } = extract(`
      @Box = *(value: Integer) -> {
        @get = () -> value
      }
    `);
    expect(iface.service[':Box'].public.$new).toEqual([{ args: [{ value: 'Integer' }], re: [':Box'], writes: false }]);
  });
});

// ── No validation ────────────────────────────────────────────────────────────

describe('extract — no validation', () => {
  it('succeeds without remote interfaces (compile would need them)', () => {
    expect(() => extract(`
      use Remote
      @fetch = (
        url: Text
      ) -->
        :response = Remote.get(:url)
        return :response as Text
      end @fetch
    `)).not.toThrow();
  });
});

// ── Round-trip: extract → compile ────────────────────────────────────────────

describe('extract + compile — round-trip', () => {
  it('extract interface from A, feed into compile of B', () => {
    const { interface: ifaceA } = extract(`
      @get = (
        url: Text
      ) -->
        return response: "hello"
      end @get
    `);

    const { ast } = extract(`
      use Remote

      @fetch = (
        url: Text
      ) -->
        :response = Remote.get(:url)
        return :response as Text
      end @fetch
    `);

    expect(() => compile(ast, { remotes: [{ path: 'Remote', service: ifaceA.service }] })).not.toThrow();
  });

  it('wrong arg count caught after round-trip', () => {
    const { interface: ifaceA } = extract(`
      @get = (key: Text) -> value: "v"
    `);

    const { ast } = extract(`
      use Store
      @go. = { Store.get() }
    `);

    expect(() => compile(ast, { remotes: [{ path: 'Store', service: ifaceA.service }] })).toThrow(/don't match/);
  });
});

// ── Round-trip with optional args ───────────────────────────────────────────

describe('extract + compile — optional args round-trip', () => {
  it('consumer can call with fewer args when interface shows ?', () => {
    const { interface: ifaceA } = extract(`
      @greet = (
        name: Text
        greeting: Text = "hello"
      ) -->
        return result: (name + " " + greeting)
      end @greet
    `);

    // `greeting` is optional
    expect(ifaceA.service.public.greet).toEqual([{ args: [{ name: 'Text', greeting: ['%opt', 'Text'] }], re: [{ result: 'Text' }], writes: false }]);

    const { ast } = extract(`
      use Greeter

      @go = () -->
        :result = Greeter.greet(name: "world")
        return :result as Text
      end @go
    `);

    // Should compile without error — greeting is optional in the interface
    expect(() => compile(ast, { remotes: [{ path: 'Greeter', service: ifaceA.service }] })).not.toThrow();
  });

  it('consumer can call with all args when interface shows ?', () => {
    const { interface: ifaceA } = extract(`
      @add = (
        a Integer
        b Integer = 0
      ) -->
        return (a + b)
      end @add
    `);

    const { ast } = extract(`
      use Math

      @go = () -->
        result Integer = Math.add(1, 2)
        return :result
      end @go
    `);

    expect(() => compile(ast, { remotes: [{ path: 'Math', service: ifaceA.service }] })).not.toThrow();
  });

  it('class with optional param in interface', () => {
    const { interface: ifaceA } = extract(`
      @Counter = *(start Integer = 0) -> {
        @get = () -> value: start
      }
    `);

    expect(ifaceA.service[':Counter'].public.$new).toEqual([{ args: [['%opt', 'Integer']], re: [':Counter'], writes: false }]);
  });
});

// ── Params document as a remote's constructor signature ─────────────────────

describe('params document — read back as constructor params', () => {
  const remote = extract(`
    *(
      t Text
      limit: Integer
    ) -->
  `).interface;
  const remotes = [{ path: './svc', params: remote.params, service: remote.service }];

  it('accepts a call matching the positional and named params', () => {
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc("a", limit: 3)
    `).ast, { remotes })).not.toThrow();
  });

  it('rejects a missing named param', () => {
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc("a")
    `).ast, { remotes })).toThrow(/missing: limit/);
  });

  it('reads past multi-line dependency entries', () => {
    const typed = extract(`
      use DB = "/db" as { get (key: Text) -> (value: Text) }
      use Lib = "./lib" as *(a: Integer, b: Text) -> { ping. () => . }
      use lim Integer = limit
    `).interface;
    expect(typed.params).toBe(
      '(\n  "/db": {\n    get (key: Text) -> (value: Text)\n  }\n' +
      '  "./lib": *(a: Integer, b: Text) -> {\n    ping. () => .\n  }\n  "limit": Integer\n)',
    );
    const typedRemotes = [{ path: './svc', params: typed.params, service: typed.service }];
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc(limit: 3)
    `).ast, { remotes: typedRemotes })).not.toThrow();
    expect(() => compile(extract(`
      use Svc = "./svc"
      @make = () -> Svc()
    `).ast, { remotes: typedRemotes })).toThrow(/missing: limit/);
  });

});
