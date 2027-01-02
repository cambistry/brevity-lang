import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use` — DI as its own declaration
//
//   use target = source [as Shape]   — one binding or destructure
//   use source, source               — shorthands, each binding its last segment
//
// A file that doesn't open with a constructor form is an actor, with no header.
// Every `use` in the file actor's own scope is hoisted into its manifest, which
// the host binds at load. The `**` header and `( DI ) actor { }` are retired.
// See notes/use-di-2026-11-17.md and notes/use-as-binding-2026-11-18.md.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  @early = {
    n Integer = Svc.n()
    return n
  }

  use Svc = "./svc" as { n () -> (Integer) }
  use Log = "./log" as { note. (Text) => . }
  use Svc = "./svc" as { n () -> (Integer) }

  count *Integer = 0

  @logged. = { Log.note("hi")... }
  use :tell = "./tell" as { tell (Text) => . }
  @told. = { tell("hi")... }

  term Note(text: Text)
  @each. = {
    sent List[Note] = List.map([Note(text: "x")]) (n Note) -> {
      Log.note(n.text)...
      n
    }
  }
  #shout = (t Text) -> "#{t}!"
  quiet = (t Text) -> "#{t}."
  @called. = {
    Log.note(#shout("up"))...
    Log.note(quiet("down"))...
  }

  @make = {
    a = new(1)
    b = new(2)
    x Integer = a.ask()
    y Integer = b.ask()
    return x + y
  }

  new = *(
    seed Integer
  ) -->
  @ask = {
    n Integer = Svc.n()
    return n + seed
  }
`;

describe('use', () => {
  it('a name declared below is visible above it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'early', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':early' } },
      { input: { id: '1', re: 7, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a second binding', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'logged.', fr: 'c' } },
      { output: { id: '1', op: { 'note.': 'hi' }, ty: 'Text', to: './log', fr: ':logged.' } },
    );
  });

  it('an op destructured from its use, silent by its document, launched', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'told.', fr: 'c' } },
      { output: { id: '1', op: { tell: 'hi' }, ty: 'Text', to: './tell', fr: ':told.' } },
    );
  });

  it('a field of a typed lambda param, as an arg, goes out typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'each.', fr: 'c' } },
      { output: { id: '1', op: { 'note.': 'x' }, ty: 'Text', to: './log', fr: expect.any(String) } },
    );
  });

  it('a call of its own function, as an arg, goes out as its value, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called.', fr: 'c' } },
      { output: { id: '1', op: { 'note.': 'up!' }, ty: 'Text', to: './log', fr: ':called.' } },
      { output: { id: '2', op: { 'note.': 'down.' }, ty: 'Text', to: './log', fr: ':called.' } },
    );
  });

  // Each instance's call comes from that instance, not from the file: its \`fr\` is the
  // scope it's sent from, its own function's (notes/from-names-the-sending-scope-2026-11-29.md),
  // and each numbers its own sends.
  it('instances built by `new =` call it, each from its own address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'make', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':1:ask' } },
      { input: { id: '1', re: 10, ty: 'Integer', fr: './svc', to: ':1:ask' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':2:ask' } },
      { input: { id: '1', re: 20, ty: 'Integer', fr: './svc', to: ':2:ask' } },
      { output: { id: '1', re: 33, ty: 'Integer', to: 'c' } },
    );
  });
});

// Documents and a value the host supplies at load, in one build. One path under two names
// (`use Svc = "./svc"`, `use :Counter = "./svc"`): each reads the path's one document. A source
// may start from a dependency a `use` above binds: after `use Board = "./board"`,
// `use Board::Column` reaches `Column` in `./board`, as `use :Column = "./board"` does
// (notes/use-from-2026-12-02.md). A typed binding (`use n Integer = limit`) is a value.
describe('use — documents and values the host supplies', () => {
  const svc = {
    public: { f: [{ args: [], re: ['Integer'], writes: false }] },
    ':Counter': {
      public: { $new: [{ args: [], re: [':Counter'], writes: false }] },
      instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
    },
  };
  const board = { public: { first: [{ re: [':Column'], writes: false }] }, types: { ':Column': [{ slug: 'Text' }] } };
  const load = { compileOptions: { remotes: [{ path: './svc', service: svc }, { path: './board', service: board }] }, constructorArgs: { limit: 41 } };
  const script = `
    use Svc = "./svc"
    use :Counter = "./svc"
    use Board = "./board"
    use Board::Column
    use n Integer = limit
    @viaService = {
      x Integer = Svc.f()
      return x
    }
    @viaClass = {
      c = Counter()
      y Integer = c.get()
      return y
    }
    @slug = {
      c Column = Board.first()
      return c.slug
    }
    @get = () -> n + 1
  `;

  it('a typed binding is a value the host supplies at load', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', re: 42, ty: 'Integer', to: 'c' } },
    );
  });

  it('one path under two names: both call the one service', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'viaService', fr: 'c' } },
      { output: { id: '1', op: 'f', to: './svc', fr: ':viaService' } },
      { input: { id: '1', re: 3, ty: 'Integer', fr: './svc' } },
      { output: { id: 'a', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: 'b', op: 'viaClass', fr: 'c' } },
      { output: { id: '2', op: '$new', to: './svc:Counter', fr: ':viaClass' } },
      { input: { id: '2', re: '#<./svc:Counter:1>', ty: './svc:Counter', fr: './svc' } },
      { output: { id: '3', op: 'get', to: './svc:Counter:1', fr: ':viaClass' } },
      { input: { id: '3', re: 4, ty: 'Integer', fr: './svc:Counter:1' } },
      { output: { id: 'b', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a source through a dependency bound above: its part is the dependency\'s, a value it replies is one', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'slug', fr: 'c' } },
      { output: { id: '1', op: 'first', to: './board', fr: ':slug' } },
      { input: { id: '1', re: { slug: 'inbox' }, ty: './board:Column', fr: './board' } },
      { output: { id: 'a', re: 'inbox', ty: 'Text', to: 'c' } },
    );
  });
});
