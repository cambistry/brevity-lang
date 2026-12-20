import { compileSource, compileActor } from '../helpers.js';
import { extract, compile } from '../../index.js';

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
// Under the hood this produces outgoing Plover messages to the path.
//
// A bare `use Alias = "/path"` has no interface of its own; compile needs one
// from the host (options.remotes).
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Compilation ─────────────────────────────────────────────────────────────

describe('file-level DI — basic compilation', () => {
  it('single dependency with constraint compiles', () => {
    expect(() => compileSource(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @query = (key: Text) -> {
        :value Text = DB.lookup(:key)
        return :value
      }
    `)).not.toThrow();
  });

  it('single dependency — compact form compiles', () => {
    expect(() => compileSource(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @query = (key: Text) -> {
        :value Text = DB.lookup(:key)
        return :value
      }
    `)).not.toThrow();
  });

  it('multiple dependencies compile', () => {
    expect(() => compileSource(`
      use DB = "/services/db" as { put. (key: Text, value: Text) => . }
      use Cache = "/services/cache" as { get (key: Text) -> (value: Text) }

      @fetch = (key: Text) -> {
        :value Text = Cache.get(:key)
        return :value
      }

      @store. = (key: Text, value: Text) -> {
        DB.put(:key, :value)...
      }
    `)).not.toThrow();
  });

  it('comma-separated dependencies compile', () => {
    expect(() => compileSource(`
      use DB = "/db" as { ping. () => . }
      use Cache = "/cache" as { ping. () => . }

      @test. = { DB.ping... }
    `)).not.toThrow();
  });

  it('bare * parses but fails compilation without interface', () => {
    // Parsing succeeds — compile rejects because no interface is available
    const { ast } = extract(`
      use Remote = "/services/remote"
      @go. = { Remote.ping... }
    `);
    expect(() => compile(ast)).toThrow(/has no type/);
  });
});

// ─── Outgoing Plover messages ───────────────────────────────────────────────────

describe('file-level DI — outgoing Plover messages', () => {
  const source = `
    use Remote = "/services/remote" as {
      ping. () => .
      greet (name: Text) -> (greeting: Text)
    }

    @ping. = { Remote.ping... }

    @greet = (
      name: Text
    ) -->
      :greeting Text = Remote.greet(:name)
      return :greeting
    end @greet
  `;

  let compiled;
  beforeAll(async () => { compiled = await compileActor(source); });

  it('silent call sends correct outgoing message', async () => {
    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '1', op: 'ping.', fr: 'c' });
    const outgoing = actor.posts.find(p => p.to === '/services/remote');
    expect(outgoing).toBeDefined();
    expect(outgoing.op).toBe('ping.');
  });

  it('call with args sends correct outgoing message', async () => {
    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '1', op: { greet: { name: 'Alice' } }, fr: 'c', 'ty': { name: 'Text' } });
    const outgoing = actor.posts.find(p => p.to === '/services/remote');
    expect(outgoing).toBeDefined();
    expect(outgoing.op).toEqual({ greet: { name: 'Alice' } });
  });
});

// ─── Full roundtrip ──────────────────────────────────────────────────────────

describe('file-level DI — full roundtrip', () => {
  const source = `
    use DB = "/services/db" as {
      lookup (key: Text) -> (value: Text)
    }
    use Math = "/services/math" as {
      double (n: Integer) -> (result: Integer)
    }

    @fetch = (
      key: Text
    ) -->
      :value Text = DB.lookup(:key)
      return :value
    end @fetch

    @compute = (
      n: Integer
    ) -->
      :result Integer = Math.double(:n)
      return answer: result + 1
    end @compute
  `;

  let compiled;
  beforeAll(async () => { compiled = await compileActor(source); });

  it('call out, mock response, return to caller', async () => {
    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '42', op: { fetch: { key: 'color' } }, fr: 'caller', 'ty': { key: 'Text' } });

    const outgoing = actor.posts.find(p => p.to === '/services/db');
    expect(outgoing).toBeDefined();
    expect(outgoing.op).toEqual({ lookup: { key: 'color' } });

    await actor.sendAsync({ id: outgoing.id, re: { value: 'blue' }, ty: { value: 'Text' } });

    const reply = actor.posts.find(p => p.to === 'caller');
    expect(reply).toBeDefined();
    expect(reply.id).toBe('42');
    expect(reply.re).toEqual({ value: 'blue' });
  });

  it('call out, transform result, return to caller', async () => {
    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '7', op: { compute: { n: 5 } }, fr: 'tester', 'ty': { n: 'Integer' } });

    const outgoing = actor.posts.find(p => p.to === '/services/math');
    expect(outgoing.op).toEqual({ double: { n: 5 } });

    await actor.sendAsync({ id: outgoing.id, re: { result: 10 }, ty: { result: 'Integer' } });

    const reply = actor.posts.find(p => p.to === 'tester');
    expect(reply.id).toBe('7');
    expect(reply.re).toEqual({ answer: 11 });
  });
});

// ─── Service coercion ────────────────────────────────────────────────────────

describe('file-level DI — service coercion with as', () => {
  it('as-cast in file body compiles', () => {
    expect(() => compileSource(`
      use Store = "/services/store" as { get (key: Text) -> (value: Text) }

      db = Store as { @get (key: Text) -> (value: Text) }

      @fetch = (key: Text) -> {
        :value Text = db.get(:key)
        return :value
      }
    `)).not.toThrow();
  });

  it("an as-cast's entry is named: a stray ',' before its '->' is an error", () => {
    expect(() => compileSource(`
      use Svc = "/services/generic" as { basic. () => . }

      narrow = Svc as { @specialized (x: Integer) , -> (result: Integer) }

      @go = (x: Integer) -> {
        :result Integer = narrow.specialized(:x)
        return :result
      }
    `)).toThrow();
  });

  it('as-cast can widen to methods not in original constraint', () => {
    expect(() => compileSource(`
      use Svc = "/services/generic" as { basic. () => . }

      narrow = Svc as { @specialized (x: Integer) -> (result: Integer) }

      @go = (x: Integer) -> {
        :result Integer = narrow.specialized(:x)
        return :result
      }
    `)).not.toThrow();
  });

  it('as-cast rejects wrong arg type', () => {
    expect(() => compileSource(`
      use Store = "/services/store" as { get (key: Text) -> (value: Text) }

      db = Store as { @get (key: Text) -> (value: Text) }

      @go = {
        :result Text = db.get(key: 42)
        return :result
      }
    `)).toThrow(/type/i);
  });
});

// ─── Inline constraint validation ────────────────────────────────────────────

describe('file-level DI — inline constraint checks', () => {
  it('rejects call to undefined method', () => {
    expect(() => compileSource(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @go. = { DB.missing() }
    `)).toThrow(/has no function 'missing'/);
  });

  it('rejects wrong arg type', () => {
    expect(() => compileSource(`
      use DB = "/services/db" as { lookup (key: Text) -> (value: Text) }

      @go. = { n Integer = 42; DB.lookup(n) }
    `)).toThrow(/don't match|type/i);
  });

  it('rejects returning silent remote call', () => {
    expect(() => compileSource(`
      use Remote = "/services/remote" as { fire. (Text) => . }

      @go = () -> Remote.fire.("hi")
    `)).toThrow(/silent/);
  });

  it('multi-method constraint compiles', () => {
    expect(() => compileSource(`
      use Store = "/services/store" as {
        lookup (key: Text) -> (value: Text)
        save. (key: Text, value: Text) => .
      }

      @read = (key: Text) -> {
        :value Text = Store.lookup(:key)
        return :value
      }

      @write. = (key: Text, value: Text) -> {
        Store.save(:key, :value)...
      }
    `)).not.toThrow();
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
  const dbManifest = { public: { lookup: [{ args: [{ key: 'Text' }], re: [{ value: 'Text' }], writes: false }] } };

  it('bare * compiles when interface supplied via options.remotes', () => {
    const { ast } = extract(`
      use DB = "/services/db"
      @go = { key Text = "test"; DB.lookup(:key) }
    `);
    expect(() => compile(ast, {
      remotes: [{ path: '/services/db', service: dbManifest }],
    })).not.toThrow();
  });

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
      remotes: [{ path: '/services/db', service: { public: { 'ping.': [{ writes: true }] } } }],
    })).toThrow(/silent/);
  });
});
