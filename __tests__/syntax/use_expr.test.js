import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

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
      { input: { id: '1', op: 'viaDestructure', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':viaDestructure' } },
      { input: { id: '1', re: 7, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('through an alias in a function body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaAlias', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':viaAlias' } },
      { input: { id: '1', re: 8, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('used directly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':direct' } },
      { input: { id: '1', re: 9, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('use("…") — in a constructor block', () => {
  it('constructs through an alias bound in the file actor', async () => {
    const actor = await createActor(`
      Thing = use("./thing") as (a: Integer) -> *{ get () -> (value: Integer) }
      t = Thing(a: 5)
      @go = { :value Integer = t.get(); return :value }
    `, {
      expects: [
        { output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<./thing:1>', ty: './thing', fr: './thing' } },
      { input: { id: '99', op: 'go', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'get', to: './thing:1' }) },
      { input: { id: '2', re: { value: 42 }, ty: { value: 'Integer' } } },
      { output: expect.objectContaining({ id: '99', re: { value: 42 }, to: 'caller' }) },
    );
  });
});

describe('use("…") — scope', () => {
  const remotes = [{ path: 'HTML', service: { public: { div: ['=f', { re: 'Integer', writes: false }] } } }];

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
