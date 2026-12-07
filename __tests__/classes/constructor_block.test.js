import { expectBehavior, compileSource, createActor } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A constructor block calls its own functions as statements: `@reg!(1)` and
// `#mark!()` run while constructing. After `@` or `#`, a declaration needs `=` or a
// newline after its name, so a name followed by `(` is a call. A bare name is a call
// when this body declares it, above or below, since it can't be declared twice.
// ═══════════════════════════════════════════════════════════════════════════════

// The constructor blocks of a file and its classes, and classes calling the file's dependencies.
const script = `
  a *Integer = 0
  b *Integer = 0
  d *Integer = 0
  f *Integer = 0
  early!()
  @reg! = (i Integer) -> { a <- i }
  #mark! = { b <- 5 }
  bump! = { d <- 7 }
  @seed = { return 9 }
  @reg!(3)
  #mark!()
  bump!()
  e = @seed()
  early! = { f <- 8 }

  Adder = *{
    n *Integer = 0
    @add! = (i Integer) -> { n <- n + i }
    @add!(2)
    @add!(4)
    @get = { return n }
  }

  @childCalls = {
    c = Adder()
    v = c.get()
    return v
  }

  count *Integer = 1
  @p *Integer = 0
  count <- count + 1
  @p <- 4
  chained *Integer = 0
  chained <- 1 <- 2

  Tens = *{
    n *Integer = 1
    n <- n + 10
    @get = { return n }
  }

  @childWrites = {
    c = Tens()
    v Integer = c.get()
    return v
  }

  @C = *(k Integer) -> {
    n *Integer = 0
    if k > 0 {
      n <- k * 2
    } else {
      n <- 1
    }
    @n = () -> n
  }
  flag *Boolean = true
  m *Integer = 0
  if flag {
    m <- 7
  }

  Box = *{
    n *Integer = 1
    n <- n + 4
    @get = () -> n
  }
  @loop = {
    i *Integer = 0
    repeat while Box().get() > i { i <- i + 1 }
    return i
  }

  \\ Classes calling dependencies of their file.
  use Svc = "./svc" as {
    note. () => .
    ping! () => self
    Thing *() -> { poke! () => self }
  }
  use One = "svc" as { one () -> (Integer) }

  M! = *{
    Svc.note...
    @get = { return 1 }
  }

  P = *{
    @get! = {
      Svc.ping!()
      return 2
    }
  }

  @made! = {
    w = M!()
    n Integer = w.get()
    return n
  }

  @called! = {
    p = P()
    n Integer = p.get!()
    return n
  }

  @both! = {
    Svc.ping!()
    p = P()
    n Integer = p.get!()
    return n
  }

  W = *{
    @go! = {
      Svc.ping!()
      t = Svc.Thing()
      t.poke!()
      return 2
    }
  }
  @run! = {
    w = W()
    n Integer = w.go!()
    return n
  }

  R = *{
    n Integer = One.one()
    @get = () -> n
  }
  @make = {
    w = R()
    k Integer = w.get()
    return k
  }
`;

describe('a self-call in a constructor block — validation', () => {
  it('parses in a file body and in a class body', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @reg! = (i Integer) -> { a <- i }
      @reg!(1)
      @go = { return a }
    `)).not.toThrow();
    expect(() => compileSource(`
      C = *{
        a *Integer = 0
        @reg! = (i Integer) -> { a <- i }
        @reg!(1)
      }
      @go = { return 1 }
    `)).not.toThrow();
  });

  it('a bare name declared above is a call, and the declarations after it stay', () => {
    const { interface: doc } = compileSource(`
      b *Integer = 0
      mark! = { b <- 5 }
      mark!()
      @go = { return b }
    `);
    expect(Object.keys(doc.service.public)).toEqual(['go']);
  });

  it('so is a bare name declared below', () => {
    const { interface: doc } = compileSource(`
      b *Integer = 0
      mark!()
      mark! = { b <- 5 }
      @go = { return b }
    `);
    expect(Object.keys(doc.service.public)).toEqual(['go']);
  });
});

describe('a self-call in a constructor block', () => {
  it('runs in the file\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~a' }, from: 't' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 't' } },
      { input: { id: '2', test: { get: '~b' }, from: 't' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 't' } },
      { input: { id: '3', test: { get: '~d' }, from: 't' } },
      { output: { id: '3', re: [7], ty: ['Integer'], to: 't' } },
      { input: { id: '4', test: { get: '~e' }, from: 't' } },
      { output: { id: '4', re: [9], ty: ['Integer'], to: 't' } },
      { input: { id: '5', test: { get: '~f' }, from: 't' } },
      { output: { id: '5', re: [8], ty: ['Integer'], to: 't' } },
    );
  });

  it('runs in a class\'s constructor, in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'childCalls', from: 'c' } },
      { output: { id: '1', re: [6], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a write in a constructor block — validation', () => {
  it('needs a cell', () => {
    expect(() => compileSource(`
      x <- 1
      @go = { return 1 }
    `)).toThrow(/Cannot set 'x'/);
  });
});

describe('a write in a constructor block', () => {
  it('runs in the file\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~count' }, from: 't' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 't' } },
      { input: { id: '2', test: { get: 'p' }, from: 't' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 't' } },
      { input: { id: '3', test: { get: '~chained' }, from: 't' } },
      { output: { id: '3', re: [2], ty: ['Integer'], to: 't' } },
    );
  });

  it('runs in a class\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'childWrites', from: 'c' } },
      { output: { id: '1', re: [11], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a class calling its file\'s dependency', () => {
  it('is made by its file actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'made!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });

  // A class's call goes out from its scope, under its own id, and its reply comes back
  // to that address (notes/from-names-the-sending-scope-2026-11-29.md). The caller's
  // reply waits for Svc's.
  it('gets its reply back at its function\'s address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called!', from: 'c' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':~P:1:get!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':~P:1:get!', from: './svc', ty: ['*'] } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  // Its ids are its own: one the file actor has used is no matter, since its address
  // tells the two apart.
  it('goes out under an id of its own, beside the file actor\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'both!', from: 'c' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':both!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':both!', from: './svc', ty: ['*'] } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':~P:1:get!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':~P:1:get!', from: './svc', ty: ['*'] } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a class using an actor it got from a dependency', () => {
  it('constructs it and calls it, from its function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'run!', from: 'c' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':~W:1:go!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':~W:1:go!', from: './svc', ty: ['*'] } },
      { output: { id: '2', op: '$new', to: './svc:Thing', from: ':~W:1:go!' } },
      { input: { id: '2', re: ['#<./svc:Thing:1>'], 'ty': ['./svc:Thing'], to: ':~W:1:go!', from: './svc' } },
      { output: { id: '3', op: 'poke!', to: './svc:Thing:1', from: ':~W:1:go!' } },
      { input: { id: '3', re: ['#<./svc:Thing:1>'], to: ':~W:1:go!', from: './svc:Thing:1', ty: ['*'] } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('an if statement in a constructor block', () => {
  it('runs the branch its condition picks', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], '$new'], ty: [['Integer']], to: ':C', from: 'c' } },
      { output: { id: '1', re: ['#<:C:1>'], ty: [':C'], to: 'c', from: ':C' } },
      { input: { id: '2', op: 'n', to: ':C:1', from: 'c' } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'c', from: ':C:1' } },
      { input: { id: '3', op: [[0], '$new'], ty: [['Integer']], to: ':C', from: 'c' } },
      { output: { id: '3', re: ['#<:C:2>'], ty: [':C'], to: 'c', from: ':C' } },
      { input: { id: '4', op: 'n', to: ':C:2', from: 'c' } },
      { output: { id: '4', re: [1], ty: ['Integer'], to: 'c', from: ':C:2' } },
    );
  });

  it('in the file', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~m' }, from: 't' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 't' } },
    );
  });
});

// A call on a new instance in a loop condition makes the instance: its constructor
// block runs, though the class has no params.
describe('a call on a new instance in a loop condition', () => {
  it('runs the class\'s constructor block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'loop', from: 'c' } },
      { output: { id: '1', re: [5], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

// A cell set from another actor's reply is bound as a handler's typed local is, then
// stored: the reply's one value, its `as` checked. A failed `as` fails the
// construction: a class's caller gets the failure; the file takes no message after.
describe('a cell in a class\'s constructor block set from another actor\'s reply', () => {
  it('holds the reply\'s value', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'make', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~R:1' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':~R:1' } },
        { output: { id: 'a', re: [4], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('fails the construction when the reply isn\'t its type', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'make', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~R:1' } },
        { input: { id: '1', re: ['x'], ty: ['Text'], to: ':~R:1' } },
        { output: { id: 'a', ex: { make: 'error' }, to: 'c' } },
      ],
    });
  });
});

// Its send of a local of its own carries the local's type, as a function's does.
describe('the file\'s constructor block: a cell set from another actor\'s reply, and an actor bound with no type', () => {
  const fileReply = `
    use Svc = "svc" as { one () -> (Integer) }
    use Log = "log" as {
      note. (Text) => .
      see. (Anything) => .
    }
    n Integer = Svc.one()
    t Text = "up!"
    Log.note(t)...
    C = *{ @hi = () -> "hi" }
    c = C()
    held = c
    @go. = { Log.see(held)... }
  `;

  it('holds the reply\'s value', async () => {
    await createActor(fileReply, {
      expects: [
        { output: { id: '1', op: 'one', to: 'svc' } },
        { input: { id: '1', re: [4], ty: ['Integer'] } },
        { output: { id: '2', op: [['up!'], 'note.'], ty: [['Text']], to: 'log' } },
        { input: { id: 'g', test: { get: '~n' }, from: 't' } },
        { output: { id: 'g', re: [4], ty: ['Integer'], to: 't' } },
      ],
    });
  });

  it('fails the construction when the reply isn\'t its type', async () => {
    const actor = await createActor(fileReply, {
      expects: [
        { output: { id: '1', op: 'one', to: 'svc' } },
        { input: { id: '1', re: ['x'], ty: ['Text'] } },
      ],
    });
    await expect(actor.sendAsync({ id: 'g', test: { get: '~n' }, from: 't' })).rejects.toThrow();
  });

  it('an actor it binds with no type is sent as the actor (notes/opre-text-and-addresses-2026-11-27.md)', async () => {
    await createActor(fileReply, {
      expects: [
        { output: { id: '1', op: 'one', to: 'svc' } },
        { input: { id: '1', re: [4], ty: ['Integer'] } },
        { output: { id: '2', op: [['up!'], 'note.'], ty: [['Text']], to: 'log' } },
        { input: { id: 'g', op: 'go.', from: 'c' } },
        { output: { id: '3', op: [['#<:~C:1>'], 'see.'], ty: [[':~C']], to: 'log', from: ':go.' } },
      ],
    });
  });
});

