import { compileActor, compileSource, createActor, expectActorBehavior, expectBehavior } from '../helpers.js';

// A class closes over the file actor it's declared in. It's its own actor, so each read
// of a file's cell is a message to that actor, and sees the cell as it is then.
// See notes/session-2026-11-03-class-reads-file-cells.md.

const script = String.raw`
  total *Integer = 4
  @title *Text = "box"
  k = 5

  @W = *{
    seed *Integer = total
    @get = { return total }
    @title = { return @title }
    @k = { return k }
    @sum = { return total + k }
    @seed = { return seed }
    @named = { return :total }
    @param = (total Integer) -> { return total }
    @check = {
      if total > 10 { return "big" }
      return "small"
    }
  }

  Sub = @W ^ *{}

  @bump! = { total <- total + 10 }

  @inProcess = {
    w = @W()
    x Integer = w.get()
    return x
  }

  @fromSubclass = {
    s = Sub()
    x Integer = s.get()
    return x
  }

  \ A file cell holding a class actor
  Counter = *{
    c *Integer = 5
    @get = { return c }
    @bump! = { c <- c + 1 }
  }

  counter = *Counter()

  CounterReader = *{
    @get = {
      x Integer = counter.get()
      return x
    }
  }

  @bumpCounter! = { counter.bump!() }

  @direct = {
    x Integer = counter.get()
    return x
  }

  @readCounter = {
    w = CounterReader()
    x Integer = w.get()
    return x
  }

  @bare = () -> counter.get
  @bareBind = {
    x = counter.get
    return x
  }
  @bareReturn = { return counter.get }

  \ Reads racing the owner's write
  level *Integer = 1

  Looker = *{
    seen *Integer = 0
    @look. = { seen <- level }
    @seen = { return seen }
  }

  Seven = *{
    @get = { return 7 }
  }

  seven = Seven()

  WaitLooker = *{
    seen *Integer = 0
    @look. = {
      y Integer = seven.get()
      seen <- level
    }
    @seen = { return seen }
  }

  looker = Looker()
  waitLooker = WaitLooker()

  @race! = {
    looker.look...
    level <- 5
    return 1
  }

  @seen = {
    x Integer = looker.seen()
    return x
  }

  @raceWait! = {
    waitLooker.look...
    level <- 5
    return 1
  }

  @seenWait = {
    x Integer = waitLooker.seen()
    return x
  }
`;

describe('a class reads its file\'s cells', () => {
  it('reads a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: 'get', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [4], 'ty': ['Integer'] }) },
    );
  });

  it('sees a write the file makes after the class was constructed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: 'bump!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['#<:>'] }) },
      { input: { id: '3', op: 'get', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [14], to: 'c' }) },
      { input: { id: '4', op: 'check', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '4', re: ['big'], to: 'c' }) },
    );
  });

  it('reads in its constructor block, once', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: 'bump!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['#<:>'] }) },
      { input: { id: '3', op: 'seed', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [4], to: 'c' }) },
    );
  });

  it('reads a published cell, a constant, and both in one expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: 'title', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['box'], to: 'c' }) },
      { input: { id: '3', op: 'k', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [5], to: 'c' }) },
      { input: { id: '4', op: 'sum', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '4', re: [9], to: 'c' }) },
      { input: { id: '5', op: 'check', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '5', re: ['small'], to: 'c' }) },
    );
  });

  it('names the cell in a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: 'named', to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [{ total: 4 }] }) },
    );
  });

  it('a param of the same name means the param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':W', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:W:1>'] }) },
      { input: { id: '2', op: [[7], 'param'], 'ty': [['Integer']], to: ':W:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [7], to: 'c' }) },
    );
  });

  it('reads while the file actor waits on it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inProcess', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [4], to: 'c' }) },
    );
  });

  it('a subclass reads through what it inherits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromSubclass', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [4], to: 'c' }) },
    );
  });
});

// A class can run while its file actor has nothing to wait on: a launched call, or a
// subscription callback. Its file actor still answers its reads and makes its calls.
// What the class sends and what the file actor replies can come in either order.
describe('a class reaches its file actor while the file actor is idle', () => {
  const idle = `
    use Svc = "./svc" as {
      note. (Integer) => .
      Log *(Integer) -> {}
    }
    total *Integer = 4
    @n *Integer = 0

    W = *{
      @read. = { log = Svc.Log(total) }
      @call. = { Svc.note(total)... }
    }

    Reader = *(P: *Integer) -> {
      sub P, (v Integer) -> { log = Svc.Log(v + total) }
    }

    Caller = *(P: *Integer) -> {
      sub P, (v Integer) -> { Svc.note(v + total)... }
    }

    @read = {
      w = W()
      w.read...
      return 1
    }

    @call! = {
      w = W()
      w.call...
      return 1
    }

    @watchRead = {
      r = Reader(P: @n)
      return 1
    }

    @watchCall = {
      c = Caller(P: @n)
      return 1
    }

    @bump! = { @n <- @n + 1 }
  `;

  const made = (actor) => actor.posts.filter(p => Array.isArray(p.op) && p.op[1] === '$new');
  const notes = (actor) => actor.posts.filter(p => Array.isArray(p.op) && p.op[1] === 'note.');
  const replies = (actor) => actor.posts.filter(p => p.to === 'c');

  it('a launched call reads a file cell', async () => {
    const actor = await (await compileActor(idle)).spawn();
    await actor.sendAsync({ id: '1', op: 'read', from: 'c' });
    const [log] = made(actor);
    expect(log).toEqual(expect.objectContaining({ op: [[4], '$new'], to: './svc:Log' }));
    await actor.sendAsync({ id: log.id, re: ['#<Svc:Log:1>'], 'ty': ['./svc:Log'], to: log.from, from: './svc' });
    expect(replies(actor)).toEqual([{ id: '1', re: [1], 'ty': ['Integer'], to: 'c' }]);
  });

  it('a launched call calls a file dependency', async () => {
    const actor = await (await compileActor(idle)).spawn();
    await actor.sendAsync({ id: '1', op: 'call!', from: 'c' });
    expect(notes(actor)).toEqual([expect.objectContaining({ op: [[4], 'note.'], to: './svc' })]);
    expect(replies(actor)).toEqual([{ id: '1', re: [1], 'ty': ['Integer'], to: 'c' }]);
  });

  it('a subscription callback reads a file cell', async () => {
    const actor = await (await compileActor(idle)).spawn();
    await actor.sendAsync({ id: '1', op: 'watchRead', from: 'c' });
    const [first] = made(actor);
    expect(first).toEqual(expect.objectContaining({ op: [[4], '$new'], to: './svc:Log' }));
    await actor.sendAsync({ id: first.id, re: ['#<Svc:Log:1>'], 'ty': ['./svc:Log'], to: first.from, from: './svc' });
    await actor.sendAsync({ id: '2', op: 'bump!', from: 'c' });
    const [, second] = made(actor);
    expect(second).toEqual(expect.objectContaining({ op: [[5], '$new'], to: './svc:Log' }));
    await actor.sendAsync({ id: second.id, re: ['#<Svc:Log:2>'], 'ty': ['./svc:Log'], to: second.from, from: './svc' });
    expect(replies(actor)).toEqual([
      { id: '1', re: [1], 'ty': ['Integer'], to: 'c' },
      expect.objectContaining({ id: '2', re: ['#<:>'], to: 'c' }),
    ]);
  });

  it('a subscription callback calls a file dependency', async () => {
    const actor = await (await compileActor(idle)).spawn();
    await actor.sendAsync({ id: '1', op: 'watchCall', from: 'c' });
    await actor.sendAsync({ id: '2', op: 'bump!', from: 'c' });
    expect(notes(actor)).toEqual([
      expect.objectContaining({ op: [[4], 'note.'], to: './svc' }),
      expect.objectContaining({ op: [[5], 'note.'], to: './svc' }),
    ]);
  });
});

// Writes and calls to the file are in outer_writes.test.js.
describe('a class calls its own function before its file\'s', () => {
  it('a class\'s own function of the same name is fine', () => {
    expect(() => compileSource(`
      @f = { return 6 }
      W = *{
        @f = { return 7 }
        @get = { x Integer = @f(); return x }
      }
    `)).not.toThrow();
  });
});

// A file actor that class() constructs is a file actor of its own, so a class it
// constructs reads its cells, not the first file actor's.
describe('a class constructed by a class() actor reads that actor', () => {
  const fileClass = `
    *(
      n Integer
    ) -->
    total *Integer = n

    W = *{
      k *Integer = 0
      @get = { return n + total + k }
    }

    @read = {
      w = W()
      x Integer = w.get()
      return x
    }

    @spawn = {
      child class = class(20)
      x Integer = child.read()
      return x
    }
  `;

  it('reads the class() actor\'s param and cell', async () => {
    const actor = await createActor(fileClass, { constructorArgs: [4] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'read', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [8], to: 'c' }) },
      { input: { id: '2', op: 'spawn', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [40], to: 'c' }) },
    );
  });
});

// A file cell holding a class actor. The file and its classes call the same actor.
describe('a file cell holding an actor', () => {
  it('is called by the file', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });

  it('is read with no parens: as a reply, a bind, a return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bare', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
      { input: { id: '2', op: 'bareBind', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [5], to: 'c' }) },
      { input: { id: '3', op: 'bareReturn', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [5], to: 'c' }) },
    );
  });

  it('is called by a class, and sees a call the file made', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'readCounter', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
      { input: { id: '2', op: 'bumpCounter!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['#<:>'] }) },
      { input: { id: '3', op: 'readCounter', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [6], to: 'c' }) },
    );
  });
});

// An outer read is `$get` to the owner's name, delivered like any message: the owner
// answers at its next wait or once its turn ends, never in the middle of a statement.
// A launched call doesn't run inside the turn that launched it, so the class reads the
// cell as the owner has it after that turn. Every target reads the same value.
// See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.
describe('a class reads a cell as the owner has it when it answers', () => {
  it('sees a write the owner made after launching the read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'race!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
      { input: { id: '2', op: 'seen', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [5], to: 'c' }) },
    );
  });
});

describe('a class that waits on another actor before it reads', () => {
  it('sees the write the owner made meanwhile', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'raceWait!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
      { input: { id: '2', op: 'seenWait', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [5], to: 'c' }) },
    );
  });
});
