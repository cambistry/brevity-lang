import { compileActor, compileSource, createActor, expectActorBehavior, expectBehavior } from '../helpers.js';
import { resolve } from '../../src/codegen/plover_tokens.js';

// A public class constructed from another file. `$new` with the class as selector;
// the reply's address names a sub-actor of whichever actor constructed it.

// The service every caller here is compiled against, and which the end-to-end tests run.
// `@W!` writes while constructing, as a class named with `!` must: it tells `Log`.
// `@Reader` reads `total`, a cell of the actor that made it (see classes/outer_reads.test.js).
const SVC = `
  use Log = "./log" as {
    note. () => .
  }

  term Mark(x: Integer)
  term Point(Integer, y: Integer)

  total *Integer = 4

  @Counter = (start Integer, step: Integer) -> *{
    n *Integer = start
    @get = { return n }
    @inc! = { n <- n + step }
  }

  @W! = () -> *{
    Log.note...
    @one = { return 1 }
  }

  @V = () -> *{
    @get = { return Point(1, y: 2) }
    @pair = { return (p: Point(1, y: 2), n: 1) }
  }

  @Holder = (p Point) -> *{
    @y = { return p.y }
  }

  @Reader = () -> *{
    @get = { return total }
  }

  Hidden = () -> *{
    @one = { return 1 }
  }

  @plain = { return 1 }

  @origin = { return Mark(x: 1) }

  @bump! = { total <- total + 10 }
`;

const DOC = {
  public: {
    plain: [{ re: ['Integer'], writes: false }],
    origin: [{ re: [':Mark'], writes: false }],
    'bump!': [{ re: [':*'], writes: true }],
  },
  types: { ':Mark': [{ x: 'Integer' }], ':Point': ['Integer', { y: 'Integer' }] },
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
  ':V': {
    public: { $new: [{ re: [':V'], writes: false }] },
    instance: {
      public: {
        get: [{ re: [':Point'], writes: false }],
        pair: [{ re: [{ p: ':Point', n: 'Integer' }], writes: false }],
      },
    },
  },
  ':Holder': {
    public: { $new: [{ args: [':Point'], re: [':Holder'], writes: false }] },
    instance: { public: { y: [{ re: ['Anything'], writes: false }] } },
  },
  ':Reader': {
    public: { $new: [{ re: [':Reader'], writes: false }] },
    instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
  },
};
const remotes = [{ path: './svc', service: DOC }];

// The callers: each test sends one of their handlers. CALLER names the service `Svc`;
// HEADER_CALLER binds its class `Counter` in the header.
const CALLER = String.raw`
  use Svc = "./svc"

  read = (w Anything) -> { return w.get() }
  readActor = (w Actor) -> { return w.get() }
  readTyped = (w Counter) -> { return w.get() }

  \ Caller side
  @viaSvc = {
    w = Svc.Counter(5, step: 2)
    v Integer = w.get()
    return v
  }
  @viaInstance! = {
    s = Svc()
    w = s.W!()
    return 1
  }

  \ A new actor used in place
  @chain = { return Svc.Counter(5, step: 2).get() }
  @give = { return Svc.Counter(5, step: 2) }
  @pass = { return read(Svc.Counter(5, step: 2)) }
  @passActor = { return readActor(Svc.Counter(5, step: 2)) }

  \ ... through an instance
  @instanceChain = {
    s = Svc()
    return s.Counter(5, step: 2).get()
  }
  @instanceGive = {
    s = Svc()
    return s.Counter(5, step: 2)
  }
  @instancePass = {
    s = Svc()
    return read(s.Counter(5, step: 2))
  }
  @own = { return Svc().plain() }

  \ End to end
  @construct! = {
    w = Svc.Counter(5, step: 2)
    w.inc!()
    v Integer = w.get()
    return v
  }
  @constructWriting! = {
    w W = Svc.W!()
    v Integer = w.one()
    return v
  }
  @passTyped = { return readTyped(Svc.Counter(5, step: 2)) }
  @writes! = { return Svc.Counter(5, step: 2).inc!().get() }
  @nested = { return Svc.Counter(Svc.Counter(1, step: 1).get(), step: 2).get() }
  @assign = {
    v Integer = Svc.Counter(5, step: 2).get()
    return v
  }
  @point = {
    p Svc::Mark = Svc.origin()
    return p.x
  }
  @lineal = () -> Svc.Counter(5, step: 2).get()
  @branch = {
    if 1 > 0 { return Svc.Counter(5, step: 2).get() }
    return 0
  }

  \ Svc.Reader() and s.Reader() read different actors
  @readShared! = {
    Svc.bump!()
    return Svc.Reader().get()
  }
  @readOwn! = {
    Svc.bump!()
    s = Svc()
    return s.Reader().get()
  }

  \ Type values cross to and from a class in another file
  @got = {
    w = Svc.V()
    p Svc::Point = w.get()
    x, ... = ...p
    return x
  }
  @paired = {
    w = Svc.V()
    (p: q, n: k) = w.pair()
    p Svc::Point = q
    return p.y
  }
  @field = {
    w = Svc.V()
    r = w.get()
    return r.y
  }
  @nestedField = {
    w = Svc.V()
    (p: q, n: k) = w.pair()
    return q.y
  }
  @passed = {
    w = Svc.V()
    p Svc::Point = w.get()
    h = Svc.Holder(p)
    y Integer = h.y()
    return y
  }
`;

const HEADER_CALLER = `
  use :Counter = "./svc"

  @viaHeader = {
    w = Counter(5, step: 2)
    v Integer = w.get()
    return v
  }
  @headerInPlace = {
    return Counter(1, step: 1)
  }
  @headerChain = { return Counter(5, step: 2).get() }
`;

describe('caller side', () => {
  it('Svc.Counter() sends $new, then calls the address in the reply', async () => {
    const actor = await createActor(CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'viaSvc', fr: 'c' } },
      { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':viaSvc' } },
      { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:Counter:1' }) },
    );
  });

  it('a header binding sends $new, then calls the address in the reply', async () => {
    const actor = await createActor(HEADER_CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'viaHeader', fr: 'c' } },
      { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':viaHeader' } },
      { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:Counter:1' }) },
    );
  });

  it('an instance constructs through its own address', async () => {
    const actor = await createActor(CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'viaInstance!', fr: 'c' } },
      { output: { id: '1', op: '$new', to: './svc', fr: ':viaInstance!' } },
      { input: { id: '1', re: '#<./svc:7>', 'ty': './svc', fr: './svc' } },
      { output: { id: '2', op: '$new', to: './svc:7:W!', fr: ':viaInstance!' } },
    );
  });
});

describe('checks', () => {
  it('checks members of the new actor', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      w = Svc.Counter(1, step: 1)
      @go = {
        w.nope()
        return 1
      }
    `, { remotes })).toThrow(/no method 'nope'/);
  });

  it('a class named with ! needs it at the call', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go! = {
        w = Svc.W()
        return 1
      }
    `, { remotes })).toThrow(/has no function 'W'.*W!/);
  });

  it('a class named with ! counts as a write for its caller', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        w = Svc.W!()
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes/);
    expect(() => compileSource(`
      use :W! = "./svc"
      @go = {
        w = W!()
        return 1
      }
    `, { remotes })).toThrow(/'@go' writes/);
    expect(() => compileSource(`
      use Svc = "./svc"
      @go! = {
        w = Svc.W!()
        return 1
      }
    `, { remotes })).not.toThrow();
  });

  it('a class without ! is not a write', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        w = Svc.Counter(1, step: 1)
        v Integer = w.get()
        return v
      }
    `, { remotes })).not.toThrow();
  });

  it('the annotation names the class, without !', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go! = {
        w W = Svc.W!()
        return 1
      }
    `, { remotes })).not.toThrow();
  });

  it('a header-bound class can be constructed in place', async () => {
    const actor = await createActor(HEADER_CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'headerInPlace', fr: 'c' } },
      { output: { id: '1', op: { $new: [1, { step: 1 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':headerInPlace' } },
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
    expect(() => compileSource(`
      use :Sub = "./svc"
      @go = {
        s = Sub(b: 2)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).not.toThrow();
    expect(() => compileSource(`
      use :Sub = "./svc"
      @go = {
        s = Sub(a: 1, b: 2)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).toThrow(/doesn't match any constructor clause/);
    expect(() => compileSource(`
      use :Same = "./svc"
      @go = {
        s = Same(a: 1)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).not.toThrow();
    expect(() => compileSource(`
      use :Same = "./svc"
      @go = {
        s = Same(b: 2)
        return 1
      }
    `, { remotes: [{ path: './svc', service }] })).toThrow(/doesn't match any constructor clause/);
  });

  it('a function in the doc is still a call', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      @go = {
        v Integer = Svc.plain()
        return v
      }
    `, { remotes })).not.toThrow();
  });
});

// A new actor needn't be bound first: `Svc` is an actor, and this is a message to it.
describe('a new actor used in place', () => {
  it('in a chain: $new, then a call to the address in the reply', async () => {
    const actor = await createActor(CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'chain', fr: 'c' } },
      { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':chain' } },
      { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
      { output: expect.objectContaining({ id: '2', op: 'get', to: './svc:Counter:1' }) },
    );
  });

  it('in a return: #new, and the reply carries the address', async () => {
    const actor = await createActor(CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'give', fr: 'c' } },
      { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':give' } },
      { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
      { output: { id: 'x', re: '#<./svc:Counter:1>', ty: './svc:Counter', to: 'c' } },
    );
  });

  it('as an argument: the function calls the address it was given', async () => {
    const actor = await createActor(CALLER, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'pass', fr: 'c' } },
      { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':pass' } },
      { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:Counter:1' }) },
    );
  });

  describe('through an instance', () => {
    it('asks that instance, not the shared address', async () => {
      const actor = await createActor(CALLER, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'instanceChain', fr: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', fr: ':instanceChain' } },
        { input: { id: '1', re: '#<./svc:7>', 'ty': './svc', fr: './svc' } },
        { output: { id: '2', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:7:Counter', fr: ':instanceChain' } },
        { input: { id: '2', re: '#<./svc:7:Counter:1>', 'ty': './svc:7:Counter', fr: './svc:7' } },
        { output: expect.objectContaining({ id: '3', op: 'get', to: './svc:7:Counter:1' }) },
      );
    });

    it('returned, it still asks that instance', async () => {
      const actor = await createActor(CALLER, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'instanceGive', fr: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', fr: ':instanceGive' } },
        { input: { id: '1', re: '#<./svc:7>', 'ty': './svc', fr: './svc' } },
        { output: { id: '2', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:7:Counter', fr: ':instanceGive' } },
      );
    });

    it('as an argument, it still asks that instance', async () => {
      const actor = await createActor(CALLER, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'instancePass', fr: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', fr: ':instancePass' } },
        { input: { id: '1', re: '#<./svc:7>', 'ty': './svc', fr: './svc' } },
        { output: { id: '2', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:7:Counter', fr: ':instancePass' } },
      );
    });

    it('an unclaimed entry can be constructed and called in place', async () => {
      const actor = await createActor(CALLER, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'own', fr: 'c' } },
        { output: { id: '1', op: '$new', to: './svc', fr: ':own' } },
        { input: { id: '1', re: '#<./svc:7>', 'ty': './svc', fr: './svc' } },
        { output: expect.objectContaining({ id: '2', op: 'plain', to: './svc:7' }) },
      );
    });
  });

  describe('from a header binding', () => {
    it('in a chain', async () => {
      const actor = await createActor(HEADER_CALLER, { compileOptions: { remotes } });
      await expectActorBehavior(actor,
        { input: { id: 'x', op: 'headerChain', fr: 'c' } },
        { output: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: './svc:Counter', fr: ':headerChain' } },
        { input: { id: '1', re: '#<./svc:Counter:1>', 'ty': './svc:Counter', fr: './svc' } },
        { output: expect.objectContaining({ id: '2', op: 'get', to: './svc:Counter:1' }) },
      );
    });
  });

  it('a param typed as a different class refuses it', () => {
    expect(() => compileSource(`
      use Svc = "./svc"
      read = (w W) -> { return w.one() }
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
      use Svc = "./svc" as () -> *{ get () -> (Integer) }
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
      { input: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: ':Counter', fr: 'c' } },
      { output: { id: '1', re: '#<:Counter:1>', 'ty': ':Counter', to: 'c', fr: ':Counter' } },
      { input: { id: '2', op: 'get', to: ':Counter:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: 5, to: 'c', fr: ':Counter:1' }) },
    );
  });

  it('each construction is its own actor', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: { $new: [5, { step: 2 }] }, ty: ['Integer', { step: 'Integer' }], to: ':Counter', fr: 'c' } },
      { output: expect.objectContaining({ re: '#<:Counter:1>' }) },
      { input: { id: '2', op: { $new: [10, { step: 1 }] }, ty: ['Integer', { step: 'Integer' }], to: ':Counter', fr: 'c' } },
      { output: expect.objectContaining({ re: '#<:Counter:2>' }) },
      { input: { id: '3', op: 'inc!', to: ':Counter:1', fr: 'c' } },
      { output: { id: '3', re: '#<:Counter:1>', 'ty': ':Counter', to: 'c', fr: ':Counter:1' } },
      { input: { id: '4', op: 'get', to: ':Counter:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '4', re: 7 }) },
      { input: { id: '5', op: 'get', to: ':Counter:2', fr: 'c' } },
      { output: expect.objectContaining({ id: '5', re: 10 }) },
    );
  });

  it('keeps the ! in the selector', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: '$new', to: ':W!', fr: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './log' }) },
      { output: { id: '1', re: '#<:W!:1>', 'ty': ':W!', to: 'c', fr: ':W!' } },
      { input: { id: '2', op: 'one', to: ':W!:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', re: 1 }) },
    );
  });

  // #new is an op like any other: args with no ty are refused, and the ty is checked.
  it('refuses args without a ty', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: { $new: [5, { step: 2 }] }, to: ':Counter', fr: 'c' } },
      { output: { id: '1', ex: { '$new': 'schema_required' }, to: 'c', fr: ':Counter' } },
    );
  });

  it('refuses args of the wrong type', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: { $new: ['five', { step: 2 }] }, ty: ['Text', { step: 'Integer' }], to: ':Counter', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', ex: { '$new': 'unhandled' }, to: 'c' }) },
    );
  });

  it('a private class can\'t be constructed from outside', async () => {
    await expectBehavior(SVC,
      { input: { id: '1', op: '$new', to: ':Hidden', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', ex: expect.anything() }) },
    );
  });
});

// Two compiled files talking, on every target: a caller and SVC. The relay plays the parent:
// it strips the alias from `to`, gives a `ty` tag naming ./svc to ./svc relative to it
// (`:Point`), and promotes the service's local addresses and `ty` tags as they leave
// (`./svc:Point`). A relative address starts with `:`; `ty` tags have no `#<…>`. A `$new`
// to `Svc` itself makes a fresh service actor, `Svc/7`. A caller blocks on each call, so
// it's relayed one message at a time: its next post is only meaningful once the previous
// one has been answered. It returns what the caller sent on the way, what the service
// replied to each, what the caller got back from the relay, and the caller's reply.
// Kept as a helper: some tests check the messages in the middle of the chain.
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
const localTy = (v, self) => {
  if (typeof v === 'string') return v.startsWith(`${self}:`) ? v.slice(self.length) : v;
  if (Array.isArray(v)) return v.map(x => localTy(x, self));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localTy(x, self)]));
  return v;
};
const settle = async (actor, count) => {
  for (let i = 0; i < 200 && actor.posts.length <= count; i++) await new Promise(r => setTimeout(r, 5));
};

async function relay(source, op) {
  const actors = { './svc': { actor: await (await compileActor(SVC)).spawn(), served: 0 } };
  const caller = await (await compileActor(source, { compileOptions: { remotes } })).spawn();
  await caller.sendAsync({ id: 'x', op, fr: 'c' });
  const sent = [];
  const served = [];
  const received = [];
  let answered = 0;
  for (let step = 0; step < 20; step++) {
    await settle(caller, answered);
    const msg = caller.posts[answered++];
    if (msg.to === 'c') return { sent, served, received, reply: msg };
    sent.push(msg);
    if (msg.to === './svc' && (Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : msg.op) === '$new') {
      actors['./svc:7'] = { actor: await (await compileActor(SVC)).spawn(), served: 0 };
      const relayed = { id: msg.id, re: '#<./svc:7>', 'ty': './svc', fr: './svc' };
      served.push(undefined);
      received.push(relayed);
      await caller.sendAsync(relayed);
      continue;
    }
    const name = msg.to.startsWith('./svc:7') ? './svc:7' : './svc';
    const target = actors[name];
    const to = msg.to.slice(name.length).trim();
    const arrived = 'ty' in msg ? { ty: localTy(msg.ty, './svc') } : {};
    await target.actor.sendAsync({ ...msg, ...arrived, to: to || undefined, fr: 'Caller' });
    // The service's own calls, such as `@W!` telling `Log`, aren't replies.
    let reply;
    do {
      await settle(target.actor, target.served);
      reply = target.actor.posts[target.served++];
    } while (reply && 'op' in reply);
    served.push(reply);
    const { ty, ...rest } = reply;
    const relayed = {
      ...promote(rest, name),
      ...(ty !== undefined && { ty: promoteTy(ty, name) }),
      to: undefined,
      fr: reply.fr ? resolve(reply.fr, name) : name,
    };
    received.push(relayed);
    await caller.sendAsync(relayed);
  }
  throw new Error('the caller never replied');
}

describe('end to end', () => {
  it('constructs a class from another file and calls it', async () => {
    expect((await relay(CALLER, 'construct!')).reply.re).toEqual(7);
  }, 120000);

  it('constructs a class named with ! and calls it', async () => {
    expect((await relay(CALLER, 'constructWriting!')).reply.re).toEqual(1);
  }, 120000);

  describe('in place', () => {
    it('a chain', async () => {
      expect((await relay(CALLER, 'chain')).reply.re).toEqual(5);
    }, 120000);

    it('a chain through a write', async () => {
      expect((await relay(CALLER, 'writes!')).reply.re).toEqual(7);
    }, 120000);

    it('an argument', async () => {
      expect((await relay(CALLER, 'pass')).reply.re).toEqual(5);
    }, 120000);

    it('an argument to a param of `Actor`', async () => {
      expect((await relay(CALLER, 'passActor')).reply.re).toEqual(5);
    }, 120000);

    it('an argument to a param typed as the class', async () => {
      expect((await relay(CALLER, 'passTyped')).reply.re).toEqual(5);
    }, 120000);

    it('as an arg to another construction', async () => {
      expect((await relay(CALLER, 'nested')).reply.re).toEqual(1);
    }, 120000);

    it('bound to a typed local', async () => {
      expect((await relay(CALLER, 'assign')).reply.re).toEqual(5);
    }, 120000);

    it('a lineal body', async () => {
      expect((await relay(CALLER, 'lineal')).reply.re).toEqual(5);
    }, 120000);

    it('a branch', async () => {
      expect((await relay(CALLER, 'branch')).reply.re).toEqual(5);
    }, 120000);

    it('a local annotated with a qualified type', async () => {
      expect((await relay(CALLER, 'point')).reply.re).toEqual(1);
    }, 120000);
  });

  describe('in place, from a header binding', () => {
    it('a chain', async () => {
      expect((await relay(HEADER_CALLER, 'headerChain')).reply.re).toEqual(5);
    }, 120000);
  });
});

// A class reads the cells of the actor that made it. `Svc.Reader()` asks the shared actor
// and `s.Reader()` asks `s`, so they read different `total`s: each handler first bumps the
// shared actor's.
describe('end to end: Svc.W() and s.W() read different actors', () => {
  it('Svc.Reader() reads the shared actor', async () => {
    expect((await relay(CALLER, 'readShared!')).reply.re).toEqual(14);
  }, 120000);

  it('s.Reader() reads s', async () => {
    expect((await relay(CALLER, 'readOwn!')).reply.re).toEqual(4);
  }, 120000);
});

// A type value crosses to and from a class in another file.
describe('end to end: type values cross to and from a class in another file', () => {
  it('a type value returned from a constructed class decodes in the caller', async () => {
    const { reply } = await relay(CALLER, 'got');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: 1, to: 'c' }));
  }, 120000);

  // A type's authority is the file that declares it, never the instance that uses it: the
  // instance leaves `:Point` as it is, and the caller gets it as `./svc:Point`.
  it('the class replies with the value in wire form, and its ty', async () => {
    const { sent, served } = await relay(CALLER, 'got');
    const get = sent.findIndex(m => m.op === 'get');
    expect(served[get]).toEqual({ id: expect.any(String), re: [1, { y: 2 }], ty: ':Point', to: 'Caller', fr: ':V:1' });
  }, 120000);

  it('the caller receives the ty with the file as its authority', async () => {
    const { sent, received } = await relay(CALLER, 'got');
    const get = sent.findIndex(m => m.op === 'get');
    expect(received[get]).toEqual({ id: expect.any(String), re: [1, { y: 2 }], ty: './svc:Point', to: undefined, fr: './svc:V:1' });
  }, 120000);

  it('a type nested in a reply decodes in the caller', async () => {
    const { reply } = await relay(CALLER, 'paired');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: 2, to: 'c' }));
  }, 120000);

  // Nothing types `r` or `q`, so a field is read off whatever value came back.
  it('a field of an untyped local bound to a reply is read off the value', async () => {
    const { reply } = await relay(CALLER, 'field');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: 2, to: 'c' }));
  }, 120000);

  it('a field of an untyped local destructured from a reply is read off the value', async () => {
    const { reply } = await relay(CALLER, 'nestedField');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: 2, to: 'c' }));
  }, 120000);

  it('a type nested in a reply is tagged the same way', async () => {
    const { sent, served, received } = await relay(CALLER, 'paired');
    const pair = sent.findIndex(m => m.op === 'pair');
    expect(served[pair]).toEqual({ id: expect.any(String), re: { p: [1, { y: 2 }], n: 1 }, ty: { p: ':Point', n: 'Integer' }, to: 'Caller', fr: ':V:1' });
    expect(received[pair]).toEqual({ id: expect.any(String), re: { p: [1, { y: 2 }], n: 1 }, ty: { p: './svc:Point', n: 'Integer' }, to: undefined, fr: './svc:V:1' });
  }, 120000);

  it('a type value passed to a constructor decodes in the class', async () => {
    const { reply } = await relay(CALLER, 'passed');
    expect(reply).toEqual(expect.objectContaining({ id: 'x', re: 2, to: 'c' }));
  }, 120000);

  it('the #new carries the value in wire form, and its ty', async () => {
    const { sent } = await relay(CALLER, 'passed');
    expect(sent.find(m => m.to === './svc:Holder')).toEqual({ id: expect.any(String), op: { $new: [1, { y: 2 }] }, ty: './svc:Point', to: './svc:Holder', fr: ':passed' });
  }, 120000);
});
