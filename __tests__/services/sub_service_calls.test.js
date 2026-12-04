import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// A call through another file's public singleton (a sub-service): the member path
// is the address. `Svc.s.get()` is `@get` to `Svc @s`; `Svc.s.inner.ping()` is
// `@ping` to `Svc @s @inner`. See notes/classes-as-singletons-2026-11-09.md.

const DOC = {
  public: { top: [{ re: ['Integer'], writes: false }] },
  ':s': {
    public: {
      n: [{ re: ['Integer'], writes: false }],
      get: [{ re: ['Integer'], writes: false }],
      add: [{ args: ['Integer', { by: 'Integer' }], re: ['Integer'], writes: false }],
      twice: [{ args: ['Integer'], re: ['Integer'], writes: false }],
      'note.': [{ writes: true }],
    },
    ':n': {
      public: { $get: [{ re: ['Integer'], writes: false }], $set: [{ args: ['Integer'], writes: true }] },
    },
    ':inner': { public: { ping: [{ re: ['Integer'], writes: false }] } },
  },
  ':Box': {
    public: { $new: [{ args: ['Integer'], re: [':Box'], writes: false }] },
    instance: { ':tally': { public: { get: [{ re: ['Integer'], writes: false }] } } },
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
      { input: { id: 'x', op: 'one', from: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', from: ':one' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('nests to any depth', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'nested', from: 'c' } },
      { output: { id: '1', op: 'ping', to: './svc:s:inner', from: ':nested' } },
      { input: { id: '1', re: [8], ty: ['Integer'], from: './svc:s:inner' } },
      { output: { id: 'x', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('sets a cell to its reply\'s value', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'kept!', from: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', from: ':kept!' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('carries its args and their types', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'args', from: 'c' } },
      { output: { id: '1', op: [[2, { by: 3 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':args' } },
      { input: { id: '1', re: [5], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a silent one doesn\'t wait', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'silent!', from: 'c' } },
      { output: { id: '1', op: 'note.', to: './svc:s', from: ':silent!' } },
      { output: { id: 'x', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a dependency\'s own function is still a call to the dependency', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'top', from: 'c' } },
      { output: { id: '1', op: 'top', to: './svc', from: ':top' } },
      { input: { id: '1', re: [9], ty: ['Integer'], from: './svc' } },
      { output: { id: 'x', re: [9], ty: ['Integer'], to: 'c' } },
    );
  });
});

// A lambda's call goes as the same call in the function around it does: its args, positional
// and named, with their tags; and its value is the reply's.
describe('a lambda\'s call through a sub-service', () => {
  it('sends its arg with its tag, and gives the reply\'s value', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mapped', from: 'c' } },
      { output: { id: '1', op: [[1], 'twice'], ty: [['Integer']], to: './svc:s', from: ':mapped:@0' } },
      { input: { id: '1', re: [2], ty: ['Integer'], from: './svc:s' } },
      { output: { id: '2', op: [[2], 'twice'], ty: [['Integer']], to: './svc:s', from: ':mapped:@0' } },
      { input: { id: '2', re: [4], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [[2, 4]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
    );
  });

  it('sends its named args', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mappedNamed', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 10 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':mappedNamed:@0' } },
      { input: { id: '1', re: [11], ty: ['Integer'], from: './svc:s' } },
      { output: { id: '2', op: [[2, { by: 10 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':mappedNamed:@0' } },
      { input: { id: '2', re: [12], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [[11, 12]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
    );
  });

  it('as its body\'s last value, too', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'mappedBraced', from: 'c' } },
      { output: { id: '1', op: [[1], 'twice'], ty: [['Integer']], to: './svc:s', from: ':mappedBraced:@0' } },
      { input: { id: '1', re: [2], ty: ['Integer'], from: './svc:s' } },
      { output: { id: '2', op: [[2], 'twice'], ty: [['Integer']], to: './svc:s', from: ':mappedBraced:@0' } },
      { input: { id: '2', re: [4], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [[2, 4]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
    );
  });
});

describe('a local bound to a sub-service', () => {
  it('holds its address', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'bound', from: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', from: ':bound' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('reaches the sub-services under it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'boundNested', from: 'c' } },
      { output: { id: '1', op: 'ping', to: './svc:s:inner', from: ':boundNested' } },
      { input: { id: '1', re: [8], ty: ['Integer'], from: './svc:s:inner' } },
      { output: { id: 'x', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('a call through a sub-service is checked against the document', () => {
  it('an unknown sub-service', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.nope.get()
        return 1
      }
    `, { remotes })).toThrow(/'Svc' has no sub-service 'nope'/);
  });

  it('an unknown member of a sub-service', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.s.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s' has no function 'nope'/);
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.s.inner.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.inner' has no function 'nope'/);
  });

  it('an unknown member through a bound local', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        x = Svc.s
        x.nope()
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s' has no function 'nope'/);
  });

  it('an arity mismatch', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.s.get(1)
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.get\(\)' arguments don't match any signature/);
  });

  it('a type mismatch', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.s.add("a", by: 3)
        return 1
      }
    `, { remotes })).toThrow(/'Svc.s.add\(\)' arguments don't match any signature: .*positional arg 1: expected Integer, got Text/);
  });

  it('the result has the type the document gives', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        v Integer = Svc.s.inner.ping()
        return 1
      }
    `, { remotes })).not.toThrow();
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        v Text = Svc.s.inner.ping()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        v Text = Svc.s.get()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
  });
});

// In a class, a call on a dependency is made by the file actor; one through a
// sub-service is too.
describe('a call through a sub-service from a class', () => {
  const classScript = `
    use Svc = "./svc"

    @Box = *(seed Integer) -> {
      @get = {
        v Integer = Svc.s.get()
        return v + seed
      }
    }
  `;

  it('goes to the sub-service\'s address', async () => {
    const actor = await createActor(classScript, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: [[10], '$new'], ty: [['Integer']], to: ':Box', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:Box:1>'] }) },
      { input: { id: '2', op: 'get', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:s' }) },
    );
  });
});

describe('what a call through a sub-service does to its caller', () => {
  it('a write through one is named for its path', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        Svc.s.note...
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes \(Svc\.s\.note\.\(…\)\)/);
  });
});

// An actor of a class in the document has its own sub-services (`__types.Box.services`):
// `b.tally.get()` is `@get` to `<b's address> @tally`.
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
        { output: expect.objectContaining({ op: [[5], '$new'], to: './svc:Box' }) },
        { input: { id: '1', re: ['#<./svc:Box:1>'], ty: ['./svc:Box'], from: './svc' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'local', from: 'c' } },
      { output: expect.objectContaining({ op: [[1], '$new'], to: './svc:Box' }) },
      { input: { id: '2', re: ['#<./svc:Box:2>'], ty: ['./svc:Box'], from: './svc' } },
      { output: { id: '3', op: 'get', to: './svc:Box:2:tally', from: ':local' } },
      { input: { id: '3', re: [4], ty: ['Integer'], from: './svc:Box:2:tally' } },
      { output: { id: 'x', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in a cell, goes under the actor\'s address', async () => {
    const actor = await createActor(instScript, {
      compileOptions: { remotes },
      expects: [
        { output: expect.objectContaining({ op: [[5], '$new'], to: './svc:Box' }) },
        { input: { id: '1', re: ['#<./svc:Box:1>'], ty: ['./svc:Box'], from: './svc' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'cell', from: 'c' } },
      { output: { id: '2', op: 'get', to: './svc:Box:1:tally', from: ':cell' } },
      { input: { id: '2', re: [6], ty: ['Integer'], from: './svc:Box:1:tally' } },
      { output: { id: 'x', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('is checked against the class\'s sub-services', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        b.nope.get()
        return 1
      }
    `, { remotes })).toThrow(/'b' has no sub-service 'nope'/);
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        b.tally.nope()
        return 1
      }
    `, { remotes })).toThrow(/'b.tally' has no function 'nope'/);
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        b = Svc.Box(1)
        v Text = b.tally.get()
        return 1
      }
    `, { remotes })).toThrow(/Integer/);
  });
});
