import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';
import { extract } from '../../index.js';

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

  type Note(text: Text)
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
      { input: { id: '1', op: 'early', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':early' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a second binding', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'logged.', from: 'c' } },
      { output: { id: '1', op: [['hi'], 'note.'], ty: [['Text']], to: './log', from: ':logged.' } },
    );
  });

  it('a field of a typed lambda param, as an arg, goes out typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'each.', from: 'c' } },
      { output: { id: '1', op: [['x'], 'note.'], ty: [['Text']], to: './log', from: expect.any(String) } },
    );
  });

  it('a call of its own function, as an arg, goes out as its value, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called.', from: 'c' } },
      { output: { id: '1', op: [['up!'], 'note.'], ty: [['Text']], to: './log', from: ':called.' } },
      { output: { id: '2', op: [['down.'], 'note.'], ty: [['Text']], to: './log', from: ':called.' } },
    );
  });

  // Each instance's call comes from that instance, not from the file: its \`from\` is the
  // scope it's sent from, its own function's (notes/from-names-the-sending-scope-2026-11-29.md),
  // and each numbers its own sends.
  it('instances built by `new =` call it, each from its own address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'make', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':1:ask' } },
      { input: { id: '1', re: [10], ty: ['Integer'], from: './svc', to: ':1:ask' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':2:ask' } },
      { input: { id: '1', re: [20], ty: ['Integer'], from: './svc', to: ':2:ask' } },
      { output: { id: '1', re: [33], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('use — the manifest', () => {
  it('the same binding twice is one entry', () => {
    expect(extract(script).ast.dependencies.map(d => d.name)).toEqual(['Svc', 'Log']);
  });

  it('a file with no header is an actor', () => {
    expect(extract(script).ast.fileKind).toBe('class');
    expect(extract(`
      @get = () -> 1
    `).ast.fileKind).toBe('singleton');
    expect(extract(`
      use document
      @get = () -> 1
    `).ast.fileKind).toBe('singleton');
  });

  it('a file with no header and no `use` has no dependencies', () => {
    expect(extract(`
      @get = () -> 1
    `).ast.dependencies).toEqual([]);
  });

  it('use HTML is use HTML = HTML', () => {
    expect(extract(`
      use HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML' }]);
    expect(extract(`
      use HTML = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML' }]);
  });

  it('use HTML::div is use div = HTML::div', () => {
    expect(extract(`
      use HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }] }]);
    expect(extract(`
      use div = HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }] }]);
  });

  it('use :div = HTML is use HTML::div', () => {
    expect(extract(`
      use :div = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }] }]);
    expect(extract(`
      use HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }] }]);
  });

  it('use "/service"::Widget is use Widget = "/service"::Widget', () => {
    expect(extract(`
      use "/service"::Widget
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '/service', interface: null, constructorParams: null, path: '/service', destructures: [{ local: 'Widget', remote: 'Widget' }] }]);
    expect(extract(`
      use Widget = "/service"::Widget
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '/service', interface: null, constructorParams: null, path: '/service', destructures: [{ local: 'Widget', remote: 'Widget' }] }]);
  });

  it('use d = HTML::div is use div: d = HTML', () => {
    expect(extract(`
      use d = HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'd', remote: 'div' }] }]);
    expect(extract(`
      use div: d = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'd', remote: 'div' }] }]);
  });

  it('use d Div = HTML::div is use div: d Div = HTML', () => {
    expect(extract(`
      use d Div = HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'd', remote: 'div', typeEnc: 'Div' }] }]);
    expect(extract(`
      use div: d Div = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'd', remote: 'div', typeEnc: 'Div' }] }]);
  });

  it('use :div, :span, p: para = HTML is use (:div, :span, p: para) = HTML', () => {
    expect(extract(`
      use :div, :span, p: para = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }, { local: 'span', remote: 'span' }, { local: 'para', remote: 'p' }] }]);
    expect(extract(`
      use (:div, :span, p: para) = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }, { local: 'span', remote: 'span' }, { local: 'para', remote: 'p' }] }]);
  });

  it(`use Svc = "./svc" is use Svc = './svc'`, () => {
    expect(extract(`
      use Svc = "./svc"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'Svc', interface: null, constructorParams: null, path: './svc' }]);
    expect(extract(`
      use Svc = './svc'
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'Svc', interface: null, constructorParams: null, path: './svc' }]);
  });

  it('use limit Integer = limit is use limit = limit as Integer', () => {
    expect(extract(`
      use limit Integer = limit
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'limit', paramTypeEnc: 'Integer', positional: false }]);
    expect(extract(`
      use limit = limit as Integer
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'limit', paramTypeEnc: 'Integer', positional: false }]);
  });

  it('use n Integer = size is use n = size as Integer', () => {
    expect(extract(`
      use n Integer = size
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'n', key: 'size', paramTypeEnc: 'Integer', positional: false }]);
    expect(extract(`
      use n = size as Integer
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'n', key: 'size', paramTypeEnc: 'Integer', positional: false }]);
  });

  it('use slot *Integer = slot is use slot Integer = slot', () => {
    expect(extract(`
      use slot *Integer = slot
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'slot', paramTypeEnc: 'Integer', positional: false }]);
    expect(extract(`
      use slot Integer = slot
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'FileParam', name: 'slot', paramTypeEnc: 'Integer', positional: false }]);
  });

  it('a lone name with no interface is a dependency on that name', () => {
    expect(extract(`
      use limit
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'limit', interface: null, constructorParams: null, path: 'limit' }]);
  });

  it('several shorthands, and several statements, accumulate', () => {
    const one = extract(`
      use HTML, document
      @get = () -> 1
    `).ast.dependencies;
    expect(one).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML' }, { type: 'Dependency', name: 'document', interface: null, constructorParams: null, path: 'document' }]);
    expect(extract(`
      use HTML
      use document
      @get = () -> 1
    `).ast.dependencies).toEqual(one);
  });

  it('a trailing comma carries the shorthands to the next line', () => {
    expect(extract(`
      use document,
        HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'document', interface: null, constructorParams: null, path: 'document' }, { type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML' }]);
  });

  it('a destructure may break its line after a comma', () => {
    expect(extract(`
      use :div,
        :span = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual(extract(`
      use :div, :span = HTML
      @get = () -> 1
    `).ast.dependencies);
  });

  it('destructures of one source gather into one entry', () => {
    expect(extract(`
      use :div = HTML
      use HTML::span
      use p: para = HTML
      use HTML::div
      @get = () -> 1
    `).ast.dependencies)
      .toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'div', remote: 'div' }, { local: 'span', remote: 'span' }, { local: 'para', remote: 'p' }] }]);
  });

  it('the same source under two names is two bindings', () => {
    expect(extract(`
      use A = "./svc"
      use B = "./svc"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'A', interface: null, constructorParams: null, path: './svc' }, { type: 'Dependency', name: 'B', interface: null, constructorParams: null, path: './svc' }]);
    expect(extract(`
      use a = HTML::div
      use b = HTML::div
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'a', remote: 'div' }, { local: 'b', remote: 'div' }] }]);
  });

  it('quoted segments: a path, a quoted last segment renamed, a chain', () => {
    expect(extract(`
      use Svc = "//host/x"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'Svc', interface: null, constructorParams: null, path: '//host/x' }]);
    expect(extract(`
      use myEl = HTML::"my-el"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ local: 'myEl', remote: 'my-el' }] }]);
    expect(extract(`
      use el = 'my-actor'::"my-el"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'my-actor', interface: null, constructorParams: null, path: 'my-actor', destructures: [{ local: 'el', remote: 'my-el' }] }]);
  });

  it('`as` claims the shape: an interface, a constructor profile', () => {
    expect(extract(`
      use Svc = "./svc" as { n () -> (Integer) }
      @get = () -> 1
    `).ast.dependencies).toEqual([
      { type: 'Dependency', name: 'Svc', interface: '{\n  n () -> (Integer)\n}', constructorParams: null, path: './svc', interfaceDoc: expect.any(Object) },
    ]);
    expect(extract(`
      use Svc = "./svc" as {
        n () -> (Integer)
      }
      @get = () -> 1
    `).ast.dependencies).toEqual(extract(`
      use Svc = "./svc" as { n () -> (Integer) }
      @get = () -> 1
    `).ast.dependencies);
    expect(extract(`
      use Thing = "./thing" as *(a: Integer) -> { get () -> (Integer) }
      @get = () -> 1
    `).ast.dependencies).toEqual([
      { type: 'Dependency', name: 'Thing', interface: '{\n  get () -> (Integer)\n}', constructorParams: [{ name: 'a', typeEnc: 'Integer', positional: false }], path: './thing', interfaceDoc: expect.any(Object), constructorArrow: '->' },
    ]);
  });

  it('an unclaimed destructure of a source', () => {
    expect(extract(`
      use :em, ... = "./html"
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: './html', interface: null, constructorParams: null, path: './html', destructures: [{ local: 'em', remote: 'em' }, { spread: true }] }]);
  });

  it('a discard in a destructure', () => {
    expect(extract(`
      use div: _, ... = HTML
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: 'HTML', interface: null, constructorParams: null, path: 'HTML', destructures: [{ remote: 'div', discard: true }, { spread: true }] }]);
  });

  it('`use` in a whole-file actor { … }', () => {
    const wrapped = extract(`
      actor {
        use document
        use Svc = "./svc"
        @get = () -> 1
      }
    `);
    expect(wrapped.ast.fileKind).toBe('singleton');
    expect(wrapped.ast.dependencies).toEqual(extract(`
      use document
      use Svc = "./svc"
      @get = () -> 1
    `).ast.dependencies);
  });
});

describe('use — in inner scopes, the entry is the file\'s', () => {
  it('in a nested actor', () => {
    expect(extract(`
      inner = actor {
        use document
        @get = () -> 1
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['document']);
  });

  it('in a class body', () => {
    expect(extract(`
      C = *(n Integer) -> {
        use document
        @get = () -> n
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['document']);
  });

  it('in a function body', () => {
    expect(extract(`
      @get = {
        use document
        return 1
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['document']);
  });

  it('in a conditional', () => {
    expect(extract(`
      @get = (n Integer) -> {
        if n > 0 {
          use document
        }
        return 1
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['document']);
  });

  it('in a `new =` constructor body', () => {
    expect(extract(`
      new = *(
        seed Integer
      ) -->
      use document
      @n = () -> seed
    `).ast.dependencies.map(d => d.path)).toEqual(['document']);
  });
});

describe('use — errors', () => {
  it('with nothing after it', () => {
    expect(() => compileSource(`
      use
      @get = () -> 1
    `)).toThrow(`'use' takes a binding or names: 'use HTML', 'use Svc = "./svc"'`);
  });

  it('a shorthand whose last segment is quoted', () => {
    expect(() => compileSource(`
      use HTML::"my-el"
      @get = () -> 1
    `))
      .toThrow(`'use HTML::"my-el"' has nothing to bind: its last segment isn't a name — write 'use myEl = HTML::"my-el"'`);
  });

  it('shorthands and a binding in one statement', () => {
    expect(() => compileSource(`
      use HTML, d = x
      @get = () -> 1
    `)).toThrow("'use HTML, d = x': a statement is either names ('use HTML, document') or one binding ('use … = source')");
    expect(() => compileSource(`
      use :div = HTML, span
      @get = () -> 1
    `)).toThrow("'use :div = HTML, span': a statement is either names ('use HTML, document') or one binding ('use … = source'), not both");
  });

  it('a destructure by position', () => {
    expect(() => compileSource(`
      use a, b = X
      @get = () -> 1
    `)).toThrow("a 'use' destructure is by name");
  });

  it('a shape claimed twice', () => {
    expect(() => compileSource(`
      use Lib Thing = "./lib" as { n () -> (Integer) }
      @get = () -> 1
    `))
      .toThrow(`'use Lib Thing = "./lib" as { n () -> (Integer) }' claims its shape twice`);
  });

  it('a source of three segments', () => {
    expect(() => compileSource(`
      use x = a::b::c
      @get = () -> 1
    `))
      .toThrow("'use x = a::b::c': a source of more than two segments isn't supported yet");
  });

  it('a value from a quoted source', () => {
    expect(() => compileSource(`
      use n Integer = "./a"
      @get = () -> n
    `))
      .toThrow(`'use n Integer = "./a"': a value's source is a name, not '"./a"'`);
  });

  it('a whole-file actor { … } after a `use`', () => {
    expect(() => compileSource(`
      use document
      actor {
        @get = () -> 1
      }
    `)).toThrow(/a whole-file 'actor \{ … \}' must open the file/);
  });

  it('a dependency entry in a factory\'s params', () => {
    expect(() => compileSource(`
      *(
        n Integer
        "./svc": Svc
      ) -->
      @get = () -> n
    `)).toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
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
      col Column = Board.first()
      return col.slug
    }
    @get = () -> n + 1
  `;

  it('a typed binding is a value the host supplies at load', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', re: [42], ty: ['Integer'], to: 'c' } },
    );
  });

  it('one path under two names: both call the one service', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'viaService', from: 'c' } },
      { output: { id: '1', op: 'f', to: './svc', from: ':viaService' } },
      { input: { id: '1', re: [3], ty: ['Integer'], from: './svc' } },
      { output: { id: 'a', re: [3], ty: ['Integer'], to: 'c' } },
      { input: { id: 'b', op: 'viaClass', from: 'c' } },
      { output: { id: '2', op: '$new', to: './svc:Counter', from: ':viaClass' } },
      { input: { id: '2', re: ['#<./svc:Counter:1>'], ty: ['./svc:Counter'], from: './svc' } },
      { output: { id: '3', op: 'get', to: './svc:Counter:1', from: ':viaClass' } },
      { input: { id: '3', re: [4], ty: ['Integer'], from: './svc:Counter:1' } },
      { output: { id: 'b', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a source through a dependency bound above: its part is the dependency\'s, a value it replies is one', async () => {
    const actor = await createActor(script, load);
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'slug', from: 'c' } },
      { output: { id: '1', op: 'first', to: './board', from: ':slug' } },
      { input: { id: '1', re: [{ slug: 'inbox' }], ty: ['./board:Column'], from: './board' } },
      { output: { id: 'a', re: ['inbox'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a binding below is no binding above', () => {
    expect(() => compileSource(`
      use Board::Column
      use Board = "./board"
      @n = () -> 1
    `, { remotes: [{ path: './board', service: board }] }))
      .toThrow(`'use Board::Column' reaches 'Board' before 'use Board = "./board"' binds it — bind it above`);
  });
});
