import { compileSource, compileActor } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Destructuring in DI — file-level params
//
// Public members can be destructured from injected services using the `:`
// sigil in a `use`'s target. From the client's perspective, functions,
// constants, and cells are all the same thing: addressable ops.
//
// Forms:
//   use :Name = "./path"                    single destructure
//   use :A, :B, :C = "./path"               multiple destructures
//   use remote: local = "./path"            aliased destructure
//   use remote: local Type = "./path"       aliased with type annotation
//
// Destructurable member kinds (all @-prefixed in the source):
//   @fn = (args) -> result        function
//   @pub = "magic"                constant
//   @value *Integer = 1           cell
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Compilation — single destructure ────────────────────────────────────────

describe('destructure params — single function', () => {
  const manifest = {
    ':Point': {
      public: { $new: [{ args: ['Integer', 'Integer'], re: [':Point'], writes: false }] },
      instance: {
        public: { x: [{ re: ['Integer'], writes: false }], y: [{ re: ['Integer'], writes: false }] },
      },
    },
  };

  it('single destructured function compiles', () => {
    expect(() => compileSource(`
      use :Point = "./geometry"

      @go = () -->
        p = Point(1, 2)
        return :p
      end @go
    `, { remotes: [{ path: './geometry', service: manifest }] })).not.toThrow();
  });

  it('compact single-line form compiles', () => {
    expect(() => compileSource(`
      use :Point = "./geometry"

      @go = () -->
        p = Point(1, 2)
        return :p
      end @go
    `, { remotes: [{ path: './geometry', service: manifest }] })).not.toThrow();
  });
});

describe('destructure params — single constant', () => {
  const manifest = { public: { MAGIC: [{ re: ['Text'], writes: false }] } };

  it('destructured constant compiles', () => {
    expect(() => compileSource(`
      use :MAGIC = "./config"

      @go = () -> value: MAGIC as Text
    `, { remotes: [{ path: './config', service: manifest }] })).not.toThrow();
  });
});

describe('destructure params — single cell', () => {
  const manifest = { public: { count: [{ re: ['Integer'], writes: false }] } };

  it('destructured cell read compiles', () => {
    expect(() => compileSource(`
      use :count = "./counter"

      @go = () -->
        n Integer = count
        return :n
      end @go
    `, { remotes: [{ path: './counter', service: manifest }] })).not.toThrow();
  });
});

// ─── Compilation — multiple destructures ─────────────────────────────────────

describe('destructure params — multiple members', () => {
  const domDocument = {
    public: {
      Element: [{ re: ['Element'], writes: false }],
      div: [{ re: ['Element'], writes: false }],
      p: [{ re: ['Element'], writes: false }],
    },
  };
  const mixedManifest = {
    public: {
      greet: [{ args: [{ name: 'Text' }], re: [{ greeting: 'Text' }], writes: false }],
      VERSION: [{ re: ['Text'], writes: false }],
      count: [{ re: ['Integer'], writes: false }],
    },
  };

  it('multiple destructured functions compile', () => {
    expect(() => compileSource(`
      use :Element, :div, :p = "./dom"

      @render = () -->
        d = div()
        para = p()
        return :d
      end @render
    `, { remotes: [{ path: './dom', service: domDocument }] })).not.toThrow();
  });

  it('mixed function, constant, and cell destructures compile', () => {
    expect(() => compileSource(`
      use :greet, :VERSION, :count = "./service"

      @go = () -->
        msg Text = greet("world")
        return :msg
      end @go
    `, { remotes: [{ path: './service', service: mixedManifest }] })).not.toThrow();
  });
});

// ─── Compilation — aliased destructures ──────────────────────────────────────

describe('destructure params — aliasing', () => {
  const manifest = {
    public: {
      create: [{ re: ['Text'], writes: false }],
      CONFIG: [{ re: ['Text'], writes: false }],
      Func: [{ re: ['Text'], writes: false }],
      Scale: [{ re: ['Integer'], writes: false }],
    },
    ':Point': {
      public: { $new: [{ args: ['Integer', 'Integer'], re: [':Point'], writes: false }] },
      instance: { public: { x: [{ re: ['Integer'], writes: false }] } },
    },
  };

  it('aliased destructure compiles', () => {
    expect(() => compileSource(`
      use create: fn = "./service"

      @go = () -->
        result = fn()
        return :result
      end @go
    `, { remotes: [{ path: './service', service: manifest }] })).not.toThrow();
  });

  it('aliased destructure with type annotation compiles', () => {
    expect(() => compileSource(`
      use CONFIG: cfg Text = "./service"

      @go = () -> value: cfg
    `, { remotes: [{ path: './service', service: manifest }] })).not.toThrow();
  });

  it('multiple aliased destructures compile', () => {
    expect(() => compileSource(`
      use Func: fn, CONFIG: cfg Text = "./service"

      @go = () -->
        result = fn()
        return :result
      end @go
    `, { remotes: [{ path: './service', service: manifest }] })).not.toThrow();
  });

  it('mixed bare and aliased destructures compile', () => {
    expect(() => compileSource(`
      use :Point, Scale: scale Integer = "./service"

      @go = () -->
        p = Point(1, 2)
        return :p
      end @go
    `, { remotes: [{ path: './service', service: manifest }] })).not.toThrow();
  });
});

// ─── Compilation — an unclaimed source ───────────────────────────────────────

describe('destructure params — unclaimed source', () => {
  it('with a document, compiles', () => {
    const manifest = {
      public: { greet: [{ args: [{ name: 'Text' }], re: [{ greeting: 'Text' }], writes: false }] },
    };
    expect(() => compileSource(`
      use :greet = "./service"

      @go = () -> 1
    `, { remotes: [{ path: './service', service: manifest }] })).not.toThrow();
  });

  it('without a document, throws', () => {
    expect(() => compileSource(`
      use :Point = "./geometry"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});

// ─── Compilation — a destructure without a document must fail ───────────────

describe('destructure params — requires interface', () => {
  it('bare * without remotes throws', () => {
    expect(() => compileSource(`
      use :Point = "./geometry"

      @go = () -->
        p = Point(1, 2)
        return :p
      end @go
    `)).toThrow(/has no type/);
  });

  it('multiple destructures without remotes throws', () => {
    expect(() => compileSource(`
      use :greet, :VERSION = "./service"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });

  it('aliased destructure without remotes throws', () => {
    expect(() => compileSource(`
      use Func: fn = "./service"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});

// ─── Compilation — with inline service interface ─────────────────────────────

describe('destructure params — inline interface', () => {
  it('destructure with explicit inline interface compiles', () => {
    expect(() => compileSource(`
      use :greet = "./greeter" as {
        greet (name: Text) -> (greeting: Text)
      }

      @go = (
        name: Text
      ) -->
        :greeting Text = greet(name: name)
        return :greeting
      end @go
    `)).not.toThrow();
  });
});

// ─── Extraction — params rendering ───────────────────────────────────────────

describe('destructure params — extraction', () => {
  it('single destructure renders in iface.params (key only; the destructure is a binding)', () => {
    const { interface: iface } = extract(`
      use :Point = "./geometry"
    `);
    expect(iface.params).toBe('(\n  "./geometry":\n)');
  });

  it('multiple destructures render in iface.params', () => {
    const { interface: iface } = extract(`
      use :Element, :div, :p = "./dom"
    `);
    expect(iface.params).toContain('./dom');
  });

  it('aliased destructure renders in iface.params', () => {
    const { interface: iface } = extract(`
      use Func: fn, CONFIG: cfg Text = "./service"
    `);
    expect(iface.params).toContain('./service');
  });

  it('destructured member appears in constructor block with qualified path', () => {
    const { interface: iface } = extract(`
      use :Point = "./geometry"

      @go = (p Point) -> p
    `);
    expect(iface.service.public.go).toEqual([{ args: ['./geometry:Point'], re: ['./geometry:Point'], writes: false }]);
  });
});

// ─── Outgoing Plover messages ───────────────────────────────────────────────────

// One script for the outgoing-message and roundtrip describes.
const greeterManifest = {
  public: {
    greet: [{ args: [{ name: 'Text' }], re: [{ greeting: 'Text' }], writes: false }],
    'ping.': [{ writes: true }],
  },
};
const greeter = `
  use :greet, :ping. = "./greeter"

  @go = (
    name: Text
  ) -->
    :greeting Text = greet(name: name)
    return :greeting
  end @go

  @silent. = { ping... }

  @hello = (
    name: Text
  ) -->
    :greeting Text = greet(name: name)
    return :greeting
  end @hello
`;

describe('destructure params — outgoing messages', () => {

  it('destructured function call sends message to source service', async () => {
    const compiled = await compileActor(greeter, { compileOptions: { remotes: [{ path: './greeter', service: greeterManifest }] } });

    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '1', op: { go: { name: 'Alice' } }, fr: 'caller', 'ty': { name: 'Text' } });

    const outgoing = actor.posts.find(p => p.op && (
      (typeof p.op === 'string' && p.op === 'greet') ||
      (p.op !== null && typeof p.op === 'object' && 'greet' in p.op)
    ));
    expect(outgoing).toBeDefined();
  });

  it('destructured silent call sends message to source service', async () => {
    const compiled = await compileActor(greeter, { compileOptions: { remotes: [{ path: './greeter', service: greeterManifest }] } });

    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '1', op: 'silent.', fr: 'caller' });

    const outgoing = actor.posts.find(p => p.op === 'ping.');
    expect(outgoing).toBeDefined();
  });
});

// ─── Full roundtrip ──────────────────────────────────────────────────────────

describe('destructure params — full roundtrip', () => {
  it('destructured function: call out, mock response, return to caller', async () => {
    const compiled = await compileActor(greeter, { compileOptions: { remotes: [{ path: './greeter', service: greeterManifest }] } });

    const actor = await compiled.spawn();
    await actor.sendAsync({ id: '42', op: { hello: { name: 'Alice' } }, fr: 'caller', 'ty': { name: 'Text' } });

    const outgoing = actor.posts.find(p => p.op && (
      (typeof p.op === 'string' && p.op === 'greet') ||
      (p.op !== null && typeof p.op === 'object' && 'greet' in p.op)
    ));
    expect(outgoing).toBeDefined();

    await actor.sendAsync({ id: outgoing.id, re: { greeting: 'Hello, Alice!' }, ty: { greeting: 'Text' } });

    const reply = actor.posts.find(p => p.to === 'caller');
    expect(reply).toBeDefined();
    expect(reply.id).toBe('42');
    expect(reply.re).toEqual({ greeting: 'Hello, Alice!' });
  });
});

// ─── Destructured class — actor routing ──────────────────────────────────────

// Class construction roundtrip for destructured members (`use :Counter = …`,
// `Counter(…)` sends `$new`): classes/public_class_across_files.test.js.
// describe('destructure params — class roundtrip', () => { ... });

// ─── Validation / error cases ────────────────────────────────────────────────

describe('destructure params — validation', () => {
  it('rejects duplicate destructure names across deps', () => {
    expect(() => compileSource(`
      use :foo = "./a"
      use :foo = "./b"

      @go = () -> 1
    `)).toThrow();
  });

  it('bare * without remotes rejects even with destructures', () => {
    expect(() => compileSource(`
      use :greet = "./service"
      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});

// ─── Uniform addressable ops ─────────────────────────────────────────────────

describe('destructure params — uniform addressable ops', () => {
  const manifest = {
    public: {
      greet: [{ args: [{ name: 'Text' }], re: [{ greeting: 'Text' }], writes: false }],
      VERSION: [{ re: ['Text'], writes: false }],
      count: [{ re: ['Integer'], writes: false }],
    },
  };

  it('function, constant, and cell are all callable as ops', async () => {
    const compiled = await compileActor(`
      use :greet, :VERSION, :count = "./service"

      @useFunction = (
        name: Text
      ) -->
        :greeting Text = greet(name: name)
        return :greeting
      end @useFunction

      @useConstant = () -->
        v Text = VERSION
        return value: v
      end @useConstant

      @useCell = () -->
        n Integer = count
        return value: n
      end @useCell
    `, { compileOptions: { remotes: [{ path: './service', service: manifest }] } });

    const actor = await compiled.spawn();

    await actor.sendAsync({ id: '1', op: { useFunction: { name: 'Alice' } }, fr: 'caller', 'ty': { name: 'Text' } });
    const fnOut = actor.posts.find(p => p.op && (
      (typeof p.op === 'string' && p.op === 'greet') ||
      (p.op !== null && typeof p.op === 'object' && 'greet' in p.op)
    ));
    expect(fnOut).toBeDefined();

    await actor.sendAsync({ id: '2', op: 'useConstant', fr: 'caller' });
    const constOut = actor.posts.find(p => p.op === 'VERSION');
    expect(constOut).toBeDefined();

    await actor.sendAsync({ id: '3', op: 'useCell', fr: 'caller' });
    const cellOut = actor.posts.find(p => p.op === 'count');
    expect(cellOut).toBeDefined();
  });
});
