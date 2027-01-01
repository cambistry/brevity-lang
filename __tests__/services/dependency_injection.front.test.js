import { compile } from '../front/helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// File-level dependency injection — `use` on the file-as-actor
//
// The file actor declares each dependency with `use`: a path bound to an
// alias, with a service constraint.
//
// Forms:
//   use Alias = "/path" as { method (sig) -> (ret) }   inline constraint
//   use A = "/a" as { ... }                           one `use` per dependency
//   use B = "/b" as { ... }
//
// The alias is used to call methods: Alias.method(args).
// Under the hood this produces outgoing Wire messages to the path.
//
// A bare `use Alias = "/path"` has no interface of its own; compile needs one
// from the host (options.remotes).
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Compilation ─────────────────────────────────────────────────────────────

describe('file-level DI — basic compilation', () => {
  it('bare * parses but fails compilation without interface', () => {
    // Parsing succeeds — compile rejects because no interface is available
    const { ast } = extract(`
      use Remote = "/services/remote"
      @go. = { Remote.ping... }
    `);
    expect(() => compile(ast)).toThrow(/has no type/);
  });
});

// ─── Dependency extraction ───────────────────────────────────────────────────

describe('file-level DI — dependency extraction', () => {
  it('extract surfaces inline-constraint dep in iface.params', () => {
    const { interface: iface } = extract(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }
      @test = () -> 1
    `);
    expect(iface.params).toBe('(\n  "/services/db": {\n    lookup (key: Text) -> (value: Text)\n  }\n)');
  });

  it('extract surfaces bare dep in iface.params', () => {
    const { interface: iface } = extract(`
      use DB = "/services/db"
      @test = () -> 1
    `);
    expect(iface.params).toBe('(\n  "/services/db":\n)');
  });

  it('extract surfaces multiple dependency paths in iface.params', () => {
    const { interface: iface } = extract(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }
      use Cache = "/services/cache"
      @test = () -> 1
    `);
    expect(iface.params).toBe('(\n  "/services/db": {\n    lookup (key: Text) -> (value: Text)\n  }\n  "/services/cache":\n)');
  });

  it('a class profile\'s optional params are bracketed, a group of each kind', () => {
    const { interface: iface } = extract(`
      use Thing = "./thing" as (n Integer, m Integer = 2, k Integer = 3, a: Integer, b: Text = "x") -> *{ get () -> (value: Integer) }
      @test = () -> 1
    `);
    expect(iface.params).toBe('(\n  "./thing": (Integer, [Integer, Integer], a: Integer, [b: Text]) -> *{\n    get () -> (value: Integer)\n  }\n)');
  });

  it('a class profile\'s positional entry of a type alone is a param of that type', () => {
    const { interface: iface } = extract(`
      use Thing = "./thing" as (Integer, a: Integer) -> *{ get () -> (value: Integer) }
      @test = () -> 1
    `);
    expect(iface.params).toBe('(\n  "./thing": (Integer, a: Integer) -> *{\n    get () -> (value: Integer)\n  }\n)');
  });
});

// ─── options.remotes injection ───────────────────────────────────────────────

describe('file-level DI — options.remotes injection', () => {
  const dbManifest = { public: { lookup: ['=f', { args: { key: 'Text' }, re: { value: 'Text' }, writes: false }] } };

  it('bare * fails compilation when no interface supplied', () => {
    const { ast } = extract(`
      use DB = "/services/db"
      @go. = { DB.lookup("test") }
    `);
    expect(() => compile(ast)).toThrow(/has no type/);
  });

  it('options.remotes catches undefined method', () => {
    const { ast } = extract(`
      use DB = "/services/db"
      @go. = { DB.missing() }
    `);
    expect(() => compile(ast, {
      remotes: [{ path: '/services/db', service: dbManifest }],
    })).toThrow(/has no function 'missing'/);
  });

  it('options.remotes catches wrong arg type', () => {
    const { ast } = extract(`
      use DB = "/services/db"
      @go. = { n Integer = 42; DB.lookup(n) }
    `);
    expect(() => compile(ast, {
      remotes: [{ path: '/services/db', service: dbManifest }],
    })).toThrow(/don't match|type/i);
  });

  it('options.remotes catches returning silent call', () => {
    const { ast } = extract(`
      use DB = "/services/db" as { ping. () => . }
      @go = () -> DB.ping.()
    `);
    expect(() => compile(ast, {
      remotes: [{ path: '/services/db', service: { public: { 'ping.': ['=f', { writes: true }] } } }],
    })).toThrow(/silent/);
  });
});
