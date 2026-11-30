import { compileActor, compileSource, createActor, expectActorBehavior, expectBehavior } from '../helpers.js';
import { extract } from '../../index.js';
import { resolve } from '../../src/codegen/opre_tokens.js';

// A public class constructed from another file. `#new` with the class as selector;
// the reply's address names a sub-actor of whichever actor constructed it.

// `@W!` writes while constructing, as a class named with `!` must: it tells `Log`.
const SVC = `
  use Log = "./log" as {
    note. () => .
  }

  type Point(x: Integer)

  @Counter = *(start Integer, step: Integer) {
    n *Integer = start
    @get = { return n }
    @inc! = { n <- n + step }
  }

  @W! = *{
    Log.note...
    @one = { return 1 }
  }

  @plain = { return 1 }

  @origin = { return Point(x: 1) }
`;

const DOC = {
  public: { plain: [{ re: ['Integer'], writes: false }], origin: [{ re: [':Point'], writes: false }] },
  types: { ':Point': [{ x: 'Integer' }] },
  ':Counter': {
    public: { $new: [{ args: ['Integer', { step: 'Integer' }], re: [':Counter'], writes: false }] },
    instance: {
      public: {
        get: [{ re: ['Integer'], writes: false }],
        'inc!': [{ re: [':*'], writes: true }],
      },
    },
  },
  ':W!': {
    public: { $new: [{ re: [':W!'], writes: true }] },
    instance: { public: { one: [{ re: ['Integer'], writes: false }] } },
  },
};
const remotes = [{ path: './svc', service: DOC }];

describe('caller side', () => {
  const callers = {
    'Svc.Counter()': `use Svc = "./svc"\n@go = {\n  w = Svc.Counter(5, step: 2)\n  v Integer = w.get()\n  return v\n}\n`,
    'a header binding': `use :Counter = "./svc"\n@go = {\n  w = Counter(5, step: 2)\n  v Integer = w.get()\n  return v\n}\n`,
  };
  const target = { 'Svc.Counter()': './svc:Counter', 'a header binding': './svc:Counter' };

  for (const [label, source] of Object.entries(callers)) {
    it(`${label} sends #new, then calls the address in the reply`, async () => {
      const actor = await createActor(source, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'go', from: 'c' } },
        { output: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: target[label], from: ':go' } },
        { input: { id: '1', re: ['#<./svc:Counter:1>'], 'ty': ['./svc:Counter'], from: './svc' } },
        { output: expect.objectContaining({ op: 'get', to: './svc:Counter:1' }) },
      );
    });
  }

  it('an instance constructs through its own address', async () => {
    const actor = await createActor(`use Svc = "./svc"\n@go! = {\n  s = Svc()\n  w = s.W!()\n  return 1\n}\n`, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'go!', from: 'c' } },
      { output: { id: '1', op: '$new', to: './svc', from: ':go!' } },
      { input: { id: '1', re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' } },
      { output: { id: '2', op: '$new', to: 'Svc/7:W!', from: ':go!' } },
    );
  });
});

describe('checks', () => {
  const compile = (source) => compileSource(source, { remotes });
  const header = 'use Svc = "./svc"\n';

  it('checks members of the new actor', () => {
    expect(() => compile(`${header}w = Svc.Counter(1, step: 1)\n@go = {\n  w.nope()\n  return 1\n}\n`)).toThrow(/no method 'nope'/);
  });

  it('a class named with ! needs it at the call', () => {
    expect(() => compile(`${header}@go! = {\n  w = Svc.W()\n  return 1\n}\n`)).toThrow(/has no function 'W'.*W!/);
  });

  it('a class named with ! counts as a write for its caller', () => {
    expect(() => compile(`${header}@go = {\n  w = Svc.W!()\n  return 1\n}\n`)).toThrow(/'@go' writes/);
    expect(() => compile(`use :W! = "./svc"\n@go = {\n  w = W!()\n  return 1\n}\n`)).toThrow(/'@go' writes/);
    expect(() => compile(`${header}@go! = {\n  w = Svc.W!()\n  return 1\n}\n`)).not.toThrow();
  });

  it('a class without ! is not a write', () => {
    expect(() => compile(`${header}@go = {\n  w = Svc.Counter(1, step: 1)\n  v Integer = w.get()\n  return v\n}\n`)).not.toThrow();
  });

  it('the annotation names the class, without !', () => {
    expect(() => compile(`${header}@go! = {\n  w W = Svc.W!()\n  return 1\n}\n`)).not.toThrow();
  });

  it('a header-bound class can be constructed in place', async () => {
    const actor = await createActor('use :Counter = "./svc"\n@go = {\n  return Counter(1, step: 1)\n}\n', { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'go', from: 'c' } },
      { output: { id: '1', op: [[1, { step: 1 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: './svc:Counter', from: ':go' } },
    );
  });

  it('a class with a constructor of its own takes its own params; one without, its parent\'s', () => {
    const service = {
      ':Base': {
        public: { $new: [{ args: [{ a: 'Integer' }], re: [':Base'], writes: false }] },
        instance: {},
      },
      ':Sub': {
        extends: [':Base'],
        public: { $new: [{ args: [{ b: 'Integer' }], re: [':Sub'], writes: false }] },
        instance: {},
      },
      ':Same': {
        extends: [':Base'],
        public: { $new: [{ args: [{ a: 'Integer' }], re: [':Same'], writes: false }] },
        instance: {},
      },
    };
    const check = (cls, args) => compileSource(`use :${cls} = "./svc"\n@go = {\n  s = ${cls}(${args})\n  return 1\n}\n`, { remotes: [{ path: './svc', service }] });
    expect(() => check('Sub', 'b: 2')).not.toThrow();
    expect(() => check('Sub', 'a: 1, b: 2')).toThrow(/doesn't match any constructor clause/);
    expect(() => check('Same', 'a: 1')).not.toThrow();
    expect(() => check('Same', 'b: 2')).toThrow(/doesn't match any constructor clause/);
  });

  it('a function in the doc is still a call', () => {
    expect(() => compile(`${header}@go = {\n  v Integer = Svc.plain()\n  return v\n}\n`)).not.toThrow();
  });
});

// A new actor needn't be bound first: `Svc` is an actor, and this is a message to it.
describe('a new actor used in place', () => {
  const script = `
    use Svc = "./svc"

    read = (w) { return w.get() }

    @chain = { return Svc.Counter(5, step: 2).get() }
    @give = { return Svc.Counter(5, step: 2) }
    @pass = { return read(Svc.Counter(5, step: 2)) }
  `;
  const compileOptions = { remotes };

  it('in a chain: #new, then a call to the address in the reply', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'chain', from: 'c' } },
      { output: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: './svc:Counter', from: ':chain' } },
      { input: { id: '1', re: ['#<./svc:Counter:1>'], 'ty': ['./svc:Counter'], from: './svc' } },
      { output: expect.objectContaining({ id: '2', op: 'get', to: './svc:Counter:1' }) },
    );
  });

  it('in a return: #new, and the reply carries the address', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'give', from: 'c' } },
      { output: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: './svc:Counter', from: ':give' } },
      { input: { id: '1', re: ['#<./svc:Counter:1>'], 'ty': ['./svc:Counter'], from: './svc' } },
      { output: { id: 'x', re: ['#<./svc:Counter:1>'], ty: ['./svc:Counter'], to: 'c' } },
    );
  });

  it('as an argument: the function calls the address it was given', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'pass', from: 'c' } },
      { output: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: './svc:Counter', from: ':pass' } },
      { input: { id: '1', re: ['#<./svc:Counter:1>'], 'ty': ['./svc:Counter'], from: './svc' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:Counter:1' }) },
    );
  });

  describe('through an instance', () => {
    const script = `
      use Svc = "./svc"

      read = (w) { return w.get() }

      @chain = {
        s = Svc()
        return s.Counter(5, step: 2).get()
      }
      @give = {
        s = Svc()
        return s.Counter(5, step: 2)
      }
      @pass = {
        s = Svc()
        return read(s.Counter(5, step: 2))
      }
      @own = { return Svc().plain() }
    `;

    it('asks that instance, not the shared address', async () => {
      const actor = await createActor(script, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'chain', from: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', from: ':chain' } },
        { input: { id: '1', re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' } },
        { output: { id: '2', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: 'Svc/7:Counter', from: ':chain' } },
        { input: { id: '2', re: ['#<Svc/7:Counter:1>'], 'ty': ['Svc/7:Counter'], from: 'Svc/7' } },
        { output: expect.objectContaining({ id: '3', op: 'get', to: 'Svc/7:Counter:1' }) },
      );
    });

    it('returned, it still asks that instance', async () => {
      const actor = await createActor(script, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'give', from: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', from: ':give' } },
        { input: { id: '1', re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' } },
        { output: { id: '2', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: 'Svc/7:Counter', from: ':give' } },
      );
    });

    it('as an argument, it still asks that instance', async () => {
      const actor = await createActor(script, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'pass', from: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', from: ':pass' } },
        { input: { id: '1', re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' } },
        { output: { id: '2', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: 'Svc/7:Counter', from: ':pass' } },
      );
    });

    it('an unclaimed entry can be constructed and called in place', async () => {
      const actor = await createActor(script, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'own', from: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', from: ':own' } },
        { input: { id: '1', re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' } },
        { output: expect.objectContaining({ id: '2', op: 'plain', to: 'Svc/7' }) },
      );
    });
  });

  describe('from a header binding', () => {
    const script = `
      use :Counter = "./svc"

      @chain = { return Counter(5, step: 2).get() }
    `;

    it('in a chain', async () => {
      const actor = await createActor(script, { compileOptions });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'chain', from: 'c' } },
        { output: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: './svc:Counter', from: ':chain' } },
        { input: { id: '1', re: ['#<./svc:Counter:1>'], 'ty': ['./svc:Counter'], from: './svc' } },
        { output: expect.objectContaining({ id: '2', op: 'get', to: './svc:Counter:1' }) },
      );
    });
  });

  it('a param typed as a different class refuses it', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      read = (w W) { return w.one() }
      @go = { return read(Svc.Counter(1, step: 1)) }
    `, { remotes })).toThrow(/not assignable to 'W'/);
  });

  it('checks members of the new actor', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = { return Svc.Counter(1, step: 1).nope() }
    `, { remotes })).toThrow(/no method 'nope'/);
  });

  it('a file-level construction can\'t be used in place', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      n Integer = Svc.Counter(1, step: 1).get()
      @go = { return n }
    `, { remotes })).toThrow(/Bind the new 'Counter' first/);
  });

  it('a class named with ! still counts as a write for its caller', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = { return Svc.W!().one() }
    `, { remotes })).toThrow(/'@go' writes/);
  });
});

// Construction and messaging are told apart by the call: `Svc(…)` constructs,
// `Svc.f()` messages. A document, where there is one, checks either.
describe('constructing and messaging a dependency', () => {
  it('a declared constructor can be constructed', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as *() -> { get () -> (Integer) }
      @go = {
        s = Svc()
        v Integer = s.get()
        return v
      }
    `)).not.toThrow();
  });

  it('an unclaimed dependency with a constructor document can be constructed', () => {
    expect(() => compileSource(`
      use Thing = "./thing"
      @go = {
        t = Thing(a: 5)
        v Integer = t.get()
        return v
      }
    `, { remotes: [{ path: './thing', service: {
      public: { $new: [{ args: [{ a: 'Integer' }], re: [':'], writes: false }] },
      instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
    } }] })).not.toThrow();
  });
});

// `::` names types. A class has no `::` form: `w W` is how to annotate one.
describe('qualified annotations', () => {
  it('a wrong qualified type is refused', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        p Svc::Nope = Svc.origin()
        return 1
      }
    `, { remotes })).toThrow(/Nope/);
  });

  it('an alias that isn\'t in the header is refused', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        p Other::Point = Svc.origin()
        return 1
      }
    `, { remotes })).toThrow(/Other/);
  });

  it('a class has no :: form', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        w Svc::Counter = Svc.Counter(1, step: 1)
        return 1
      }
    `, { remotes })).toThrow(/'Svc::Counter' names a class.*w Counter/);
  });
});

describe('receiver side', () => {
  it('constructs, replies with an address, and routes to the new actor', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: ':Counter', from: 'c' } },
      { output: { id: '1', re: ['#<:Counter:1>'], 'ty': [':Counter'], to: 'c', from: ':Counter' } },
      { input: { id: '2', op: 'get', to: ':Counter:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [5], to: 'c', from: ':Counter:1' }) },
    );
  });

  it('each construction is its own actor', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: [[5, { step: 2 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: ':Counter', from: 'c' } },
      { output: expect.objectContaining({ re: ['#<:Counter:1>'] }) },
      { input: { id: '2', op: [[10, { step: 1 }], '$new'], ty: [['Integer', { step: 'Integer' }]], to: ':Counter', from: 'c' } },
      { output: expect.objectContaining({ re: ['#<:Counter:2>'] }) },
      { input: { id: '3', op: 'inc!', to: ':Counter:1', from: 'c' } },
      { output: { id: '3', re: ['#<:Counter:1>'], 'ty': [':Counter'], to: 'c', from: ':Counter:1' } },
      { input: { id: '4', op: 'get', to: ':Counter:1', from: 'c' } },
      { output: expect.objectContaining({ id: '4', re: [7] }) },
      { input: { id: '5', op: 'get', to: ':Counter:2', from: 'c' } },
      { output: expect.objectContaining({ id: '5', re: [10] }) },
    );
  });

  it('keeps the ! in the selector', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: '$new', to: ':W!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './log' }) },
      { output: { id: '1', re: ['#<:W!:1>'], 'ty': [':W!'], to: 'c', from: ':W!' } },
      { input: { id: '2', op: 'one', to: ':W!:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [1] }) },
    );
  });

  // #new is an op like any other: args with no ty are refused, and the ty is checked.
  it('refuses args without a ty', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: [[5, { step: 2 }], '$new'], to: ':Counter', from: 'c' } },
      { output: { id: '1', ex: { '$new': 'schema_required' }, to: 'c', from: ':Counter' } },
    );
  });

  it('refuses args of the wrong type', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: [['five', { step: 2 }], '$new'], ty: [['Text', { step: 'Integer' }]], to: ':Counter', from: 'c' } },
      { output: expect.objectContaining({ id: '1', ex: { '$new': 'unhandled' }, to: 'c' }) },
    );
  });

  it('a private class can\'t be constructed from outside', async () => {
    await expectBehavior(`Hidden = *{\n  @one = { return 1 }\n}\n@go = { return 1 }\n`,
      { input: { id: '1', op: '$new', to: ':Hidden', from: 'c' } },
      { output: expect.objectContaining({ id: '1', ex: expect.anything() }) },
    );
  });
});

// Two compiled files talking, on every target. The relay plays the parent: it strips
// the alias from `to`, and promotes the sender's local addresses and `ty` tags as they
// leave. A relative address starts with `:`; `ty` tags have no `#<…>`.
describe('end to end', () => {
  const promoteTy = (v, name) => {
    if (typeof v === 'string') return resolve(v, name);
    if (Array.isArray(v)) return v.map(x => promoteTy(x, name));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, promoteTy(x, name)]));
    return v;
  };
  const promote = (v, name) => {
    if (typeof v === 'string') return v.replace(/#<([^>]*)>/g, (_, c) => `#<${resolve(c, name)}>`);
    if (Array.isArray(v)) return v.map(x => promote(x, name));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, promote(x, name)]));
    return v;
  };

  // A caller blocks on each call, so it's relayed one message at a time: its next post
  // is only meaningful once the previous one has been answered.
  async function relay(caller, svc, first) {
    const settle = async (actor, count) => {
      for (let i = 0; i < 200 && actor.posts.length <= count; i++) await new Promise(resolve => setTimeout(resolve, 5));
    };
    await caller.sendAsync(first);
    let answered = 0;
    let served = 0;
    for (let step = 0; step < 20; step++) {
      await settle(caller, answered);
      const msg = caller.posts[answered++];
      if (msg.to === 'c') return msg;
      const to = msg.to.startsWith('./svc') ? msg.to.slice('./svc'.length).trim() : msg.to;
      await svc.sendAsync({ ...msg, to: to || undefined, from: 'Caller' });
      // The service's own calls, such as `@W!` telling `Log`, aren't replies.
      let reply;
      do {
        await settle(svc, served);
        reply = svc.posts[served++];
      } while (reply && 'op' in reply);
      const { ty, ...rest } = reply;
      await caller.sendAsync({ ...promote(rest, './svc'), ...('ty' in reply ? { ty: promoteTy(ty, './svc') } : {}), to: undefined, from: reply.from ? resolve(reply.from, './svc') : './svc' });
    }
    throw new Error('the caller never replied');
  }

  const run = async (source, op) => {
    const svc = await (await compileActor(SVC)).spawn();
    const caller = await (await compileActor(source, { compileOptions: { remotes } })).spawn();
    const reply = await relay(caller, svc, { id: 'x', op, from: 'c' });
    return reply.re;
  };

  it('constructs a class from another file and calls it', async () => {
    expect(await run(`use Svc = "./svc"\n@go! = {\n  w = Svc.Counter(5, step: 2)\n  w.inc!()\n  v Integer = w.get()\n  return v\n}\n`, 'go!')).toEqual([7]);
  }, 120000);

  it('constructs a class named with ! and calls it', async () => {
    expect(await run(`use Svc = "./svc"\n@go! = {\n  w W = Svc.W!()\n  v Integer = w.one()\n  return v\n}\n`, 'go!')).toEqual([1]);
  }, 120000);

  describe('in place', () => {
    const script = `
      use Svc = "./svc"

      read = (w) { return w.get() }
      readTyped = (w Counter) { return w.get() }

      @chain = { return Svc.Counter(5, step: 2).get() }
      @passTyped = { return readTyped(Svc.Counter(5, step: 2)) }
      @writes! = { return Svc.Counter(5, step: 2).inc!().get() }
      @pass = { return read(Svc.Counter(5, step: 2)) }
      @nested = { return Svc.Counter(Svc.Counter(1, step: 1).get(), step: 2).get() }
      @assign = {
        v Integer = Svc.Counter(5, step: 2).get()
        return v
      }
      @point = {
        p Svc::Point = Svc.origin()
        return p.x
      }
      @lineal = () -> Svc.Counter(5, step: 2).get()
      @branch = {
        if 1 > 0 { return Svc.Counter(5, step: 2).get() }
        return 0
      }
    `;

    it('a chain', async () => {
      expect(await run(script, 'chain')).toEqual([5]);
    }, 120000);

    it('a chain through a write', async () => {
      expect(await run(script, 'writes!')).toEqual([7]);
    }, 120000);

    it('an argument', async () => {
      expect(await run(script, 'pass')).toEqual([5]);
    }, 120000);

    it('an argument to a param typed as the class', async () => {
      expect(await run(script, 'passTyped')).toEqual([5]);
    }, 120000);

    it('as an arg to another construction', async () => {
      expect(await run(script, 'nested')).toEqual([1]);
    }, 120000);

    it('bound to a typed local', async () => {
      expect(await run(script, 'assign')).toEqual([5]);
    }, 120000);

    it('a lineal body', async () => {
      expect(await run(script, 'lineal')).toEqual([5]);
    }, 120000);

    it('a branch', async () => {
      expect(await run(script, 'branch')).toEqual([5]);
    }, 120000);

    it('a local annotated with a qualified type', async () => {
      expect(await run(script, 'point')).toEqual([1]);
    }, 120000);
  });

  describe('in place, from a header binding', () => {
    const script = `
      use :Counter = "./svc"

      @chain = { return Counter(5, step: 2).get() }
    `;

    it('a chain', async () => {
      expect(await run(script, 'chain')).toEqual([5]);
    }, 120000);
  });
});

// A class reads the cells of the actor that made it (see classes/outer_reads.test.js).
// `Svc.Reader()` asks the shared actor and `s.Reader()` asks `s`, so they read different
// `total`s. The relay holds the shared actor, and makes a fresh one for `#new` to `Svc`.
describe('end to end: Svc.W() and s.W() read different actors', () => {
  const READER_SVC = `
    total *Integer = 4

    @Reader = *{
      @get = { return total }
    }

    @bump! = { total <- total + 10 }
  `;
  const readerRemotes = [{ path: './svc', service: {
    public: { 'bump!': [{ re: [':*'], writes: true }] },
    ':Reader': {
      public: { $new: [{ re: [':Reader'], writes: false }] },
      instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
    },
  } }];
  const shared = `use Svc = "./svc"\n@read = { return Svc.Reader().get() }\n`;
  const own = `use Svc = "./svc"\n@read = {\n  s = Svc()\n  return s.Reader().get()\n}\n`;

  const promote = (v, name) => {
    if (typeof v === 'string') return v.replace(/#<([^>]*)>/g, (_, c) => `#<${resolve(c, name)}>`);
    if (Array.isArray(v)) return v.map(x => promote(x, name));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, promote(x, name)]));
    return v;
  };
  const settle = async (actor, count) => {
    for (let i = 0; i < 200 && actor.posts.length <= count; i++) await new Promise(resolve => setTimeout(resolve, 5));
  };

  async function read(callerSource) {
    const svc = await (await compileActor(READER_SVC)).spawn();
    await svc.sendAsync({ id: 'b', op: 'bump!', from: 'other' });
    await settle(svc, 0);
    const actors = { './svc': { actor: svc, served: 1 } };
    const caller = await (await compileActor(callerSource, { compileOptions: { remotes: readerRemotes } })).spawn();
    await caller.sendAsync({ id: 'x', op: 'read', from: 'c' });
    let answered = 0;
    for (let step = 0; step < 20; step++) {
      await settle(caller, answered);
      const msg = caller.posts[answered++];
      if (msg.to === 'c') return msg.re;
      if (msg.to === './svc' && (Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : msg.op) === '$new') {
        actors['Svc/7'] = { actor: await (await compileActor(READER_SVC)).spawn(), served: 0 };
        await caller.sendAsync({ id: msg.id, re: ['#<Svc/7>'], 'ty': ['./svc'], from: './svc' });
        continue;
      }
      const name = msg.to.startsWith('Svc/7') ? 'Svc/7' : './svc';
      const target = actors[name];
      const to = msg.to.slice(name.length).trim();
      await target.actor.sendAsync({ ...msg, to: to || undefined, from: 'Caller' });
      await settle(target.actor, target.served);
      const reply = target.actor.posts[target.served++];
      await caller.sendAsync({ ...promote(reply, name), to: undefined, from: reply.from ? resolve(reply.from, name) : name });
    }
    throw new Error('the caller never replied');
  }

  it('Svc.Reader() reads the shared actor', async () => {
    expect(await read(shared)).toEqual([14]);
  }, 120000);

  it('s.Reader() reads s', async () => {
    expect(await read(own)).toEqual([4]);
  }, 120000);
});

// A type value crosses to and from a class in another file. Two compiled files, joined
// by a relay that plays the parent: it puts the sender's name in front of each local
// address and each local ty tag.
describe('end to end: type values cross to and from a class in another file', () => {
  const POINT_SVC = `
    type Point(Integer, y: Integer)

    @W = *{
      @get = { return Point(1, y: 2) }
      @pair = { return (p: Point(1, y: 2), n: 1) }
    }

    @Holder = *(p Point) {
      @y = { return p.y }
    }
  `;
  const pointRemotes = [{ path: './svc', service: extract(POINT_SVC).interface.service }];
  const CALLER = `
    use Svc = "./svc"

    @got = {
      w = Svc.W()
      p Svc::Point = w.get()
      x, ... = p
      return x
    }

    @paired = {
      w = Svc.W()
      (p: q, n: k) = w.pair()
      p Svc::Point = q
      return p.y
    }

    @field = {
      w = Svc.W()
      r = w.get()
      return r.y
    }

    @nestedField = {
      w = Svc.W()
      (p: q, n: k) = w.pair()
      return q.y
    }

    @passed = {
      w = Svc.W()
      p Svc::Point = w.get()
      h = Svc.Holder(p)
      y Integer = h.y()
      return y
    }
  `;

  const promote = (v, name) => {
    if (typeof v === 'string') return v.replace(/#<([^>]*)>/g, (_, c) => `#<${resolve(c, name)}>`);
    if (Array.isArray(v)) return v.map(x => promote(x, name));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, promote(x, name)]));
    return v;
  };
  const promoteTy = (v, name) => {
    if (typeof v === 'string') return resolve(v, name);
    if (Array.isArray(v)) return v.map(x => promoteTy(x, name));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, promoteTy(x, name)]));
    return v;
  };
  const settle = async (actor, count) => {
    for (let i = 0; i < 200 && actor.posts.length <= count; i++) await new Promise(resolve => setTimeout(resolve, 5));
  };

  // A parent delivering into a file gives a tag naming that file relative to it.
  const localTy = (v, self) => {
    if (typeof v === 'string') return v.startsWith(`${self}:`) ? v.slice(self.length) : v;
    if (Array.isArray(v)) return v.map(x => localTy(x, self));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localTy(x, self)]));
    return v;
  };

  // What the caller sent on the way, what Svc replied to each, what the caller got
  // back from the relay, and the caller's reply.
  async function call(op) {
    const svc = await (await compileActor(POINT_SVC)).spawn();
    const caller = await (await compileActor(CALLER, { compileOptions: { remotes: pointRemotes } })).spawn();
    await caller.sendAsync({ id: 'x', op, from: 'c' });
    const sent = [];
    const svcReplies = [];
    const received = [];
    let answered = 0;
    let served = 0;
    for (let step = 0; step < 20; step++) {
      await settle(caller, answered);
      const msg = caller.posts[answered++];
      if (msg.to === 'c') return { sent, served: svcReplies, received, reply: msg };
      sent.push(msg);
      const to = msg.to.slice('./svc'.length).trim();
      // A tag naming ./svc reaches ./svc relative to it: `:Point`.
      const arrived = 'ty' in msg ? { ty: localTy(msg.ty, './svc') } : {};
      await svc.sendAsync({ ...msg, ...arrived, to: to || undefined, from: 'Caller' });
      await settle(svc, served);
      svcReplies.push(svc.posts[served]);
      const { ty, ...reply } = svc.posts[served++];
      const relayed = {
        ...promote(reply, './svc'),
        ...(ty !== undefined && { ty: promoteTy(ty, './svc') }),
        to: undefined,
        from: reply.from ? resolve(reply.from, './svc') : './svc',
      };
      received.push(relayed);
      await caller.sendAsync(relayed);
    }
    throw new Error('the caller never replied');
  }

  it('a type value returned from a constructed class decodes in the caller', async () => {
    const { reply } = await call('got');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: [1], to: 'c' }));
  }, 120000);

  // A type's authority is the file that declares it, never the instance that uses it: the
  // instance leaves `:Point` as it is, and the caller gets it as `./svc:Point`.
  it('the class replies with the value in wire form, and its ty', async () => {
    const { sent, served } = await call('got');
    const get = sent.findIndex(m => m.op === 'get');
    expect(served[get]).toEqual({ id: expect.any(String), re: [[1, { y: 2 }]], ty: [':Point'], to: 'Caller', from: ':W:1' });
  }, 120000);

  it('the caller receives the ty with the file as its authority', async () => {
    const { sent, received } = await call('got');
    const get = sent.findIndex(m => m.op === 'get');
    expect(received[get]).toEqual({ id: expect.any(String), re: [[1, { y: 2 }]], ty: ['./svc:Point'], to: undefined, from: './svc:W:1' });
  }, 120000);

  it('a type nested in a reply decodes in the caller', async () => {
    const { reply } = await call('paired');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: [2], to: 'c' }));
  }, 120000);

  // Nothing types `r` or `q`, so a field is read off whatever value came back.
  it('a field of an untyped local bound to a reply is read off the value', async () => {
    const { reply } = await call('field');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: [2], to: 'c' }));
  }, 120000);

  it('a field of an untyped local destructured from a reply is read off the value', async () => {
    const { reply } = await call('nestedField');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: [2], to: 'c' }));
  }, 120000);

  it('a type nested in a reply is tagged the same way', async () => {
    const { sent, served, received } = await call('paired');
    const pair = sent.findIndex(m => m.op === 'pair');
    expect(served[pair]).toEqual({ id: expect.any(String), re: [{ p: [1, { y: 2 }], n: 1 }], ty: [{ p: ':Point', n: 'Integer' }], to: 'Caller', from: ':W:1' });
    expect(received[pair]).toEqual({ id: expect.any(String), re: [{ p: [1, { y: 2 }], n: 1 }], ty: [{ p: './svc:Point', n: 'Integer' }], to: undefined, from: './svc:W:1' });
  }, 120000);

  it('a type value passed to a constructor decodes in the class', async () => {
    const { reply } = await call('passed');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: [2], to: 'c' }));
  }, 120000);

  it('the #new carries the value in wire form, and its ty', async () => {
    const { sent } = await call('passed');
    expect(sent.find(m => m.to === './svc:Holder')).toEqual({ id: expect.any(String), op: [[[1, { y: 2 }]], '$new'], ty: [['./svc:Point']], to: './svc:Holder', from: ':passed' });
  }, 120000);
});
