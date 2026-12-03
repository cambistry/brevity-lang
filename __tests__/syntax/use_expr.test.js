import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use("source")` — `use` in value position
//
//   svc = use("./svc")                     an actor ref
//   :div, p: para = use("HTML")             a destructure
//   n Integer = use("./svc").n()           used directly
//
// The expression is the dependency the host supplies for its source. It is
// hoisted into the file's manifest, one entry per source (shared with a `use`
// statement's), and binds nothing itself: its binding is the ordinary `=` it
// stands in, scoped where that is written. A body-form destructure of a `use`
// statement's dependency (`:div = HTML`) is scoped the same way.
// See notes/use-as-binding-2026-11-18.md.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  @viaDestructure = {
    :n = use("./svc")
    x Integer = n()
    return x
  }

  @viaAlias = {
    s = use("./svc")
    x Integer = s.n()
    return x
  }

  @direct = {
    x Integer = use('./svc').n()
    return x
  }

  use Svc = "./svc" as { n () -> (Integer) }
`;

describe('use("…") — calls reach the dependency', () => {
  it('through a destructure in a function body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaDestructure', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':viaDestructure' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through an alias in a function body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaAlias', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':viaAlias' } },
      { input: { id: '1', re: [8], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('used directly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':direct' } },
      { input: { id: '1', re: [9], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [9], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('use("…") — in a constructor block', () => {
  it('constructs through an alias bound in the file actor', async () => {
    const actor = await createActor(`
      Thing = use("./thing") as *(a: Integer) -> { get () -> (value: Integer) }
      t = Thing(a: 5)
      @go = { :value Integer = t.get(); return :value }
    `, {
      expects: [
        { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<Thing/1>'], ty: ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'go', from: 'caller' } },
      { output: expect.objectContaining({ op: 'get', to: 'Thing/1' }) },
      { input: { id: '2', re: [{ value: 42 }], ty: [{ value: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', re: [{ value: 42 }], to: 'caller' }) },
    );
  });
});

describe('use("…") — the manifest', () => {
  it('svc = use("./svc") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        svc = use("./svc")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('svc = use("./svc") as { n () -> (Integer) } has one entry, for its source', () => {
    expect(extract(`
      @go = {
        svc = use("./svc") as { n () -> (Integer) }
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it(':div = use("HTML") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        :div = use("HTML")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['HTML']);
  });

  it(':div, :span, p: para = use("HTML") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        :div, :span, p: para = use("HTML")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['HTML']);
  });

  it('n Integer = use("./svc").n() has one entry, for its source', () => {
    expect(extract(`
      @go = {
        n Integer = use("./svc").n()
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('at the file\'s level, too', () => {
    expect(extract(`
      svc = use("./svc")
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('an entry is hidden: it binds no name of its own', () => {
    expect(extract(`
      @a = () -> use("./svc")
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '__use_svc', interface: null, constructorParams: null, path: './svc', hidden: true }]);
  });

  it('`as` on the expression claims the entry\'s shape', () => {
    expect(extract(`
      @a = {
        s = use("./svc") as { n () -> (Integer) }
        return 1
      }
      @get = () -> 1
    `).ast.dependencies).toEqual([
      { type: 'Dependency', name: '__use_svc', interface: '{\n  n () -> (Integer)\n}', constructorParams: null, path: './svc', hidden: true, interfaceDoc: expect.any(Object) },
    ]);
  });

  it('two `use("HTML")` are one entry', () => {
    expect(extract(`
      @a = () -> use("HTML")
      @b = () -> use("HTML")
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '__use_HTML', interface: null, constructorParams: null, path: 'HTML', hidden: true }]);
  });

  it('with a `use` statement for the same source, before or after, one entry: the statement\'s', () => {
    expect(extract(`
      use HTML
      @a = () -> use("HTML")
      @get = () -> 1
    `).ast.dependencies.map(d => d.name)).toEqual(['HTML']);
    expect(extract(`
      @a = () -> use("HTML")
      use HTML
      @get = () -> 1
    `).ast.dependencies.map(d => d.name)).toEqual(['HTML']);
  });
});

describe('use("…") — scope', () => {
  const remotes = [{ path: 'HTML', service: { public: { div: [{ re: ['Integer'], writes: false }] } } }];

  it('a destructure binds in its function only', () => {
    expect(() => compileSource(`
      @a = {
        :div = use("HTML")
        x Integer = div()
        return x
      }
      @b = {
        x Integer = div()
        return x
      }
    `, { remotes })).toThrow(`'div' is unknown here — ':div = use("HTML")' binds it only in the scope where it's written`);
  });

  it('so does a destructure of a `use` statement\'s dependency', () => {
    expect(() => compileSource(`
      use HTML
      @a = {
        :div = HTML
        x Integer = div()
        return x
      }
      @b = {
        x Integer = div()
        return x
      }
    `, { remotes })).toThrow(`'div' is unknown here — ':div = HTML' binds it only in the scope where it's written`);
  });

  it('and an alias', () => {
    expect(() => compileSource(`
      @a = {
        h = use("HTML")
        x Integer = h.div()
        return x
      }
      @b = {
        x Integer = h.div()
        return x
      }
    `, { remotes })).toThrow(`'h' is unknown here — 'h = use("HTML")' binds it only in the scope where it's written`);
  });

  it('the same name bound in two functions is two bindings', () => {
    expect(() => compileSource(`
      @a = {
        :div = use("HTML")
        x Integer = div()
        return x
      }
      @b = {
        :div = use("HTML")
        x Integer = div()
        return x
      }
    `, { remotes })).not.toThrow();
  });

  it('at the file\'s level, an alias is the file\'s', () => {
    expect(() => compileSource(`
      h = use("HTML")
      @a = {
        x Integer = h.div()
        return x
      }
    `, { remotes })).not.toThrow();
  });
});

describe('use("…") — the claimed interface', () => {
  it('calls are checked against it', () => {
    expect(() => compileSource(`
      @a = {
        s = use("./svc") as { n () -> (Integer) }
        x Integer = s.m()
        return x
      }
    `)).toThrow(`'use("./svc")' has no function 'm'. Available: n`);
  });

  it('with no claim and no document, the source has no type', () => {
    expect(() => compileSource(`
      @a = {
        s = use("./svc")
        x Integer = s.n()
        return x
      }
    `)).toThrow(`'use("./svc")' has no type — claim one with 'as { … }', or supply its document via options.remotes`);
  });

  it('claimed twice, differently, is an error', () => {
    expect(() => extract(`
      use Svc = "./svc" as { n () -> (Integer) }
      @a = {
        s = use("./svc") as { m () -> (Integer) }
        return 1
      }
    `)).toThrow(`'use("./svc")' claims a shape its source already has — claim it once, on one 'use'`);
  });
});

describe('use("…") — errors', () => {
  it.each([
    ['a bare name', '@a = () -> use(HTML)', `a 'use' source in an expression is a string: 'use("HTML")'`],
    ['a `::` path', '@a = () -> use(HTML::div)', `'use(HTML::div)' reaches a member: write ':div = use("HTML")'`],
    ['a member reach on the result', '@a = () -> use("HTML")::div', `'use("HTML")::div' isn't supported: write ':div = use("HTML")'`],
    ['interpolation', 'x = 1\n@a = () -> use("/svc/#{x}")', `A 'use' source is static: it takes no interpolation`],
    ['no argument', '@a = () -> use()', `'use(…)' takes one source, a string: 'use("HTML")'`],
    ['more than one', '@a = () -> use("a", "b")', `'use(…)' takes one source, a string: 'use("HTML")'`],
    ['no parens, in value position', '@a = {\n  x = use "./svc"\n  return x\n}', `'use' in an expression takes its source in parens: write 'use("./svc")'`],
  ])('%s', (_, src, message) => {
    expect(() => extract(src)).toThrow(message);
  });
});
