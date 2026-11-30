import { expectBehavior, compileSource, createActor } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A constructor block calls its own functions as statements: `@reg!(1)` and
// `#mark!()` run while constructing. After `@` or `#`, a declaration needs `=` or a
// newline after its name, so a name followed by `(` is a call. A bare name is a call
// when this body declares it, above or below, since it can't be declared twice.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a self-call in a constructor block — validation', () => {
  it('parses in a file body and in a class body', () => {
    expect(() => compileSource('a *Integer = 0\n@reg! = (i Integer) { a <- i }\n@reg!(1)\n@go = { return a }\n')).not.toThrow();
    expect(() => compileSource('C = *{\n  a *Integer = 0\n  @reg! = (i Integer) { a <- i }\n  @reg!(1)\n}\n@go = { return 1 }\n')).not.toThrow();
  });

  it('a bare name declared above is a call, and the declarations after it stay', () => {
    const { interface: doc } = compileSource('b *Integer = 0\nmark! = { b <- 5 }\nmark!()\n@go = { return b }\n');
    expect(Object.keys(doc.service.public)).toEqual(['go']);
  });

  it('so is a bare name declared below', () => {
    const { interface: doc } = compileSource('b *Integer = 0\nmark!()\nmark! = { b <- 5 }\n@go = { return b }\n');
    expect(Object.keys(doc.service.public)).toEqual(['go']);
  });
});

describe('a self-call in a constructor block', () => {
  const script = `
    a *Integer = 0
    b *Integer = 0
    d *Integer = 0
    f *Integer = 0
    early!()
    @reg! = (i Integer) { a <- i }
    #mark! = { b <- 5 }
    bump! = { d <- 7 }
    @seed = { return 9 }
    @reg!(3)
    #mark!()
    bump!()
    e = @seed()
    early! = { f <- 8 }

    C = *{
      n *Integer = 0
      @add! = (i Integer) { n <- n + i }
      @add!(2)
      @add!(4)
      @get = { return n }
    }

    @file = { return (a, b, d, e, f) }

    @child = {
      c = C()
      v = c.get()
      return v
    }
  `;

  it('runs in the file\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'file', from: 'c' } },
      { output: { id: '1', re: [3, 5, 7, 9, 8], 'ty': ['Integer', 'Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it('runs in a class\'s constructor, in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'child', from: 'c' } },
      { output: { id: '1', re: [6], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a write in a constructor block — validation', () => {
  it('needs a cell', () => {
    expect(() => compileSource('x <- 1\n@go = { return 1 }\n')).toThrow(/Cannot set 'x'/);
  });
});

describe('a write in a constructor block', () => {
  const script = `
    count *Integer = 1
    @p *Integer = 0
    count <- count + 1
    @p <- 4
    chained *Integer = 0
    chained <- 1 <- 2

    C = *{
      n *Integer = 1
      n <- n + 10
      @get = { return n }
    }

    @file = { return (count, @p, chained) }

    @child = {
      c = C()
      v Integer = c.get()
      return v
    }
  `;

  it('runs in the file\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'file', from: 'c' } },
      { output: { id: '1', re: [2, 4, 2], 'ty': ['Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it('runs in a class\'s constructor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'child', from: 'c' } },
      { output: { id: '1', re: [11], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a class calling its file\'s dependency', () => {
  const script = `
    use Svc = "./svc" as {
      note. () => .
      ping! () => self
    }
    W! = *{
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
      w = W!()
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
  `;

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
      { input: { id: '1', re: ['#<Svc>'], to: ':~P:1:get!', from: './svc' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  // Its ids are its own: one the file actor has used is no matter, since its address
  // tells the two apart.
  it('goes out under an id of its own, beside the file actor\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'both!', from: 'c' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':both!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':both!', from: './svc' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':~P:1:get!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':~P:1:get!', from: './svc' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a class using an actor it got from a dependency', () => {
  const script = `
    use Svc = "./svc" as {
      ping! () => self
      Thing *() -> { poke! () => self }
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
  `;

  it('constructs it and calls it, from its function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'run!', from: 'c' } },
      { output: { id: '1', op: 'ping!', to: './svc', from: ':~W:1:go!' } },
      { input: { id: '1', re: ['#<Svc>'], to: ':~W:1:go!', from: './svc' } },
      { output: { id: '2', op: '$new', to: './svc:Thing', from: ':~W:1:go!' } },
      { input: { id: '2', re: ['#<./svc:Thing:1>'], 'ty': ['./svc:Thing'], to: ':~W:1:go!', from: './svc' } },
      { output: { id: '3', op: 'poke!', to: './svc:Thing:1', from: ':~W:1:go!' } },
      { input: { id: '3', re: ['#<./svc:Thing:1>'], to: ':~W:1:go!', from: './svc:Thing:1' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('an if statement in a constructor block', () => {
  const script = `
    @C = *(k Integer) {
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
    @m = () -> m
  `;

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
      { input: { id: '1', op: 'm', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});

// A call on a new instance in a loop condition makes the instance: its constructor
// block runs, though the class has no params.
describe('a call on a new instance in a loop condition', () => {
  const script = `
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
  `;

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
  const script = `
    use Svc = "svc" as { one () -> (Integer) }
    W = *{
      n Integer = Svc.one()
      @get = () -> n
    }
    @make = {
      w = W()
      k Integer = w.get()
      return k
    }
  `;

  it('holds the reply\'s value', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'make', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~W:1' } },
        { input: { id: '1', re: [4], ty: ['Integer'], to: ':~W:1' } },
        { output: { id: 'a', re: [4], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('fails the construction when the reply isn\'t its type', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'make', from: 'c' } },
        { output: { id: '1', op: 'one', to: 'svc', from: ':~W:1' } },
        { input: { id: '1', re: ['x'], ty: ['Text'], to: ':~W:1' } },
        { output: { id: 'a', ex: { make: 'error' }, to: 'c' } },
      ],
    });
  });
});

describe('a cell in the file\'s constructor block set from another actor\'s reply', () => {
  const script = `
    use Svc = "svc" as { one () -> (Integer) }
    n Integer = Svc.one()
    @get = () -> n
  `;

  it('holds the reply\'s value', async () => {
    await createActor(script, {
      expects: [
        { output: { id: '1', op: 'one', to: 'svc' } },
        { input: { id: '1', re: [4], ty: ['Integer'] } },
        { input: { id: 'g', op: 'get', from: 'c' } },
        { output: { id: 'g', re: [4], ty: ['Integer'], to: 'c' } },
      ],
    });
  });

  it('fails the construction when the reply isn\'t its type', async () => {
    const actor = await createActor(script, {
      expects: [
        { output: { id: '1', op: 'one', to: 'svc' } },
        { input: { id: '1', re: ['x'], ty: ['Text'] } },
      ],
    });
    await expect(actor.sendAsync({ id: 'g', op: 'get', from: 'c' })).rejects.toThrow();
  });
});
