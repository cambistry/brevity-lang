import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// A call through another file's public singleton (a sub-service): the member path
// is the address. `Svc.s.get()` is `get` to `./svc:s`; `Svc.s.inner.ping()` is
// `ping` to `./svc:s:inner`. See notes/classes-as-singletons-2026-11-09.md.

const DOC = {
  public: { top: ['=f', { re: 'Integer', writes: false }] },
  ':s': {
    public: {
      n: ['=f', { re: 'Integer', writes: false }],
      get: ['=f', { re: 'Integer', writes: false }],
      add: ['=f', { args: ['=', 'Integer', { by: 'Integer' }], re: 'Integer', writes: false }],
      twice: ['=f', { args: 'Integer', re: 'Integer', writes: false }],
      'note.': ['=f', { writes: true }],
    },
    ':n': {
      public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
    },
    ':inner': { public: { ping: ['=f', { re: 'Integer', writes: false }] } },
  },
  ':Box': {
    public: { $new: ['=f', { args: 'Integer', re: ['&', ':Box'], writes: false }] },
    instance: { ':tally': { public: { get: ['=f', { re: 'Integer', writes: false }] } } },
  },
};
const remotes = [{ path: './svc', service: DOC }];

const script = `
  use Svc = "./svc"

  @one = {
    v Integer = Svc.s.get()
    return v
  }

  @nested = {
    v Integer = Svc.s.inner.ping()
    return v
  }

  @args = {
    v Integer = Svc.s.add(2, by: 3)
    return v
  }

  @silent! = {
    Svc.s.note...
    return 1
  }

  @bound = {
    x = Svc.s
    v Integer = x.get()
    return v
  }

  @boundNested = {
    x = Svc.s
    v Integer = x.inner.ping()
    return v
  }

  @top = {
    v Integer = Svc.top()
    return v
  }

  keys *List[Integer] = [1, 2]

  @mapped = {
    xs List[Integer] = List.map(keys, (k Integer) -> Svc.s.twice(k))
    return xs
  }

  @mappedNamed = {
    xs List[Integer] = List.map(keys, (k Integer) -> Svc.s.add(k, by: 10))
    return xs
  }

  @mappedBraced = {
    xs List[Integer] = List.map(keys, (k Integer) -> { Svc.s.twice(k) })
    return xs
  }

  held *Integer = 0
  @kept! = {
    held <- Svc.s.get()
    v Integer = held + 1
    return v
  }
`;

describe('a call through a sub-service', () => {
  it('is a call to the sub-service\'s address', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'one', fr: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', fr: ':one' } },
      { input: { id: '1', re: 7, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('nests to any depth', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'nested', fr: 'c' } },
      { output: { id: '1', op: 'ping', to: './svc:s:inner', fr: ':nested' } },
      { input: { id: '1', re: 8, ty: 'Integer', fr: './svc:s:inner' } },
      { output: { id: 'x', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('sets a cell to its reply\'s value', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'kept!', fr: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', fr: ':kept!' } },
      { input: { id: '1', re: 7, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('carries its args and their types', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'args', fr: 'c' } },
      { output: { id: '1', op: { add: [2, { by: 3 }] }, ty: ['Integer', { by: 'Integer' }], to: './svc:s', fr: ':args' } },
      { input: { id: '1', re: 5, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a silent one doesn\'t wait', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'silent!', fr: 'c' } },
      { output: { id: '1', op: 'note.', to: './svc:s', fr: ':silent!' } },
      { output: { id: 'x', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a dependency\'s own function is still a call to the dependency', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'top', fr: 'c' } },
      { output: { id: '1', op: 'top', to: './svc', fr: ':top' } },
      { input: { id: '1', re: 9, ty: 'Integer', fr: './svc' } },
      { output: { id: 'x', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});

// A lambda's call goes as the same call in the function around it does: its args, positional
// and named, with their tags; and its value is the reply's.
describe('a lambda\'s call through a sub-service', () => {
  it('sends its arg with its tag, and gives the reply\'s value', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mapped', fr: 'c' } },
      { output: { id: '1', op: { twice: 1 }, ty: 'Integer', to: './svc:s', fr: ':mapped:@0' } },
      { input: { id: '1', re: 2, ty: 'Integer', fr: './svc:s' } },
      { output: { id: '2', op: { twice: 2 }, ty: 'Integer', to: './svc:s', fr: ':mapped:@0' } },
      { input: { id: '2', re: 4, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: [2, 4], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('sends its named args', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mappedNamed', fr: 'c' } },
      { output: { id: '1', op: { add: [1, { by: 10 }] }, ty: ['Integer', { by: 'Integer' }], to: './svc:s', fr: ':mappedNamed:@0' } },
      { input: { id: '1', re: 11, ty: 'Integer', fr: './svc:s' } },
      { output: { id: '2', op: { add: [2, { by: 10 }] }, ty: ['Integer', { by: 'Integer' }], to: './svc:s', fr: ':mappedNamed:@0' } },
      { input: { id: '2', re: 12, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: [11, 12], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('as its body\'s last value, too', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mappedBraced', fr: 'c' } },
      { output: { id: '1', op: { twice: 1 }, ty: 'Integer', to: './svc:s', fr: ':mappedBraced:@0' } },
      { input: { id: '1', re: 2, ty: 'Integer', fr: './svc:s' } },
      { output: { id: '2', op: { twice: 2 }, ty: 'Integer', to: './svc:s', fr: ':mappedBraced:@0' } },
      { input: { id: '2', re: 4, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: [2, 4], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });
});

describe('a local bound to a sub-service', () => {
  it('holds its address', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'bound', fr: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', fr: ':bound' } },
      { input: { id: '1', re: 7, ty: 'Integer', fr: './svc:s' } },
      { output: { id: 'x', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('reaches the sub-services under it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'boundNested', fr: 'c' } },
      { output: { id: '1', op: 'ping', to: './svc:s:inner', fr: ':boundNested' } },
      { input: { id: '1', re: 8, ty: 'Integer', fr: './svc:s:inner' } },
      { output: { id: 'x', re: 8, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a call through a sub-service is checked against the document', () => {
  it('the result has the type the document gives', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        v Integer = Svc.s.inner.ping()
        return 1
      }
    `, { remotes })).not.toThrow();
  });
});

// In a class, a call on a dependency is made by the file actor; one through a
// sub-service is too.
describe('a call through a sub-service from a class', () => {
  const classScript = `
    use Svc = "./svc"

    @Box = (seed Integer) -> *{
      @get = {
        v Integer = Svc.s.get()
        return v + seed
      }
    }
  `;

  it('goes to the sub-service\'s address', async () => {
    const actor = await createActor(classScript, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { $new: 10 }, ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: '#<:Box:1>' }) },
      { input: { id: '2', op: 'get', to: ':Box:1', fr: 'c' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:s' }) },
    );
  });
});

// An actor of a class in the document has its own sub-services (`__types.Box.services`):
// `b.tally.get()` is `get` to `<b's address>:tally`.
describe('a call through a sub-service of a class\'s actor', () => {
  const instScript = `
    use Svc = "./svc"

    box = Svc.Box(5)

    @local = {
      b = Svc.Box(1)
      v Integer = b.tally.get()
      return v
    }

    @cell = {
      v Integer = box.tally.get()
      return v
    }
  `;

  it('in a local, goes under the actor\'s address', async () => {
    const actor = await createActor(instScript, {
      compileOptions: { remotes },
      expects: [
        { output: expect.objectContaining({ op: { $new: 5 }, to: './svc:Box' }) },
        { input: { id: '1', re: '#<./svc:Box:1>', ty: './svc:Box', fr: './svc' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'local', fr: 'c' } },
      { output: expect.objectContaining({ op: { $new: 1 }, to: './svc:Box' }) },
      { input: { id: '2', re: '#<./svc:Box:2>', ty: './svc:Box', fr: './svc' } },
      { output: { id: '3', op: 'get', to: './svc:Box:2:tally', fr: ':local' } },
      { input: { id: '3', re: 4, ty: 'Integer', fr: './svc:Box:2:tally' } },
      { output: { id: 'x', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a cell, goes under the actor\'s address', async () => {
    const actor = await createActor(instScript, {
      compileOptions: { remotes },
      expects: [
        { output: expect.objectContaining({ op: { $new: 5 }, to: './svc:Box' }) },
        { input: { id: '1', re: '#<./svc:Box:1>', ty: './svc:Box', fr: './svc' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'cell', fr: 'c' } },
      { output: { id: '2', op: 'get', to: './svc:Box:1:tally', fr: ':cell' } },
      { input: { id: '2', re: 6, ty: 'Integer', fr: './svc:Box:1:tally' } },
      { output: { id: 'x', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});
