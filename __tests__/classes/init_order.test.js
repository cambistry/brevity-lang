import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A constructor block runs in text order. An actor can't read or write one of its own
// cells above the line that declares it, directly or through anything that runs there:
// a call to its own function, a class it constructs, a function handed to `over`.
// A function that only refers to a later cell, and isn't called yet, is fine.
// See notes/forward-reads-in-constructor-blocks-2026-11-11.md.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a read before its declaration — validation', () => {
  it('a direct read', () => {
    expect(() => compileSource('b Integer = a\na *Integer = 1\n@v = () -> b\n'))
      .toThrow(/'a' is read before its declaration \(by 'b'\) — declare 'a' above it/);
  });

  it('a cycle', () => {
    expect(() => compileSource('x Integer = y\ny *Integer = x\n@v = () -> x\n'))
      .toThrow(/'y' is read before its declaration \(by 'x'\)/);
  });

  it('a read in a function the block calls', () => {
    expect(() => compileSource('a *Integer = 0\nmark! = { a <- r }\nmark!()\nr Integer = 5\n@v = () -> a\n'))
      .toThrow(/'r' is read before its declaration \(by 'mark!\(…\)', through 'mark!'\)/);
  });

  it('a write in a function the block calls', () => {
    expect(() => compileSource('mark! = { late <- 1 }\nmark!()\nlate *Integer = 0\n@v = () -> late\n'))
      .toThrow(/'late' is written before its declaration \(by 'mark!\(…\)', through 'mark!'\)/);
  });

  it('a read through a chain of calls', () => {
    expect(() => compileSource('g = () -> late\nh = { return g() }\nx Integer = h()\nlate *Integer = 1\n@v = () -> x\n'))
      .toThrow(/'late' is read before its declaration \(by 'x', through 'h' → 'g'\)/);
  });

  it('a read in a function handed to `over`', () => {
    expect(() => compileSource('nx = (i Integer) -> { return i + late }\nr List[Integer] = over([1, 2], &nx)\nlate *Integer = 1\n@v = () -> r\n'))
      .toThrow(/'late' is read before its declaration \(by 'r', through 'nx'\)/);
  });

  it('a read in a lambda handed to `over`', () => {
    expect(() => compileSource('r List[Integer] = over([1, 2], (v Integer) -> v + late)\nlate *Integer = 1\n@v = () -> r\n'))
      .toThrow(/'late' is read before its declaration \(by 'r'\)/);
  });

  // A function passed to another actor may be called back while the call waits: it runs at
  // the passing line.
  it('a read in a function passed to another actor', () => {
    expect(() => compileSource(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      fn = () -> r
      x Integer = S.f(&fn)
      r Integer = 5
      @x = () -> x
    `)).toThrow(/'r' is read before its declaration \(by 'x', through 'fn'\)/);
  });

  it('a read in a lambda passed to another actor', () => {
    expect(() => compileSource(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      x Integer = S.f(() -> r)
      r Integer = 5
      @x = () -> x
    `)).toThrow(/'r' is read before its declaration \(by 'x'\)/);
  });

  it('a function passed to another actor, reading a name bound above the line, is fine', () => {
    expect(() => compileSource(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      r Integer = 5
      fn = () -> r
      x Integer = S.f(&fn)
      @x = () -> x
    `)).not.toThrow();
  });

  it("a cell passed to a child's constructor", () => {
    expect(() => compileSource('Child = (t Integer) -> *{\n  @seen = () -> t\n}\nkid = Child(total)\ntotal *Integer = 0\n@v = () -> 1\n'))
      .toThrow(/'total' is read before its declaration \(by 'kid'\)/);
  });

  it('in a class body', () => {
    expect(() => compileSource('C = () -> *{\n  b Integer = a\n  a *Integer = 1\n  @b = () -> b\n}\n@v = () -> 1\n'))
      .toThrow(/'a' is read before its declaration \(by 'b'\)/);
  });

  it('a function that refers to a later cell, not called during construction, is fine', () => {
    expect(() => compileSource('f = (n Integer) -> n + b\nb Integer = 2\n@v = { return f(1) }\n')).not.toThrow();
  });

  it("a class's functions that read a later cell are fine", () => {
    expect(() => compileSource('W = () -> *{\n  @s = () -> total\n}\nkid = W()\ntotal *Integer = 4\n@v = () -> 1\n')).not.toThrow();
  });
});

// A body runs in text order too: a cell of its own is read or written only below its line.
describe("a read before its declaration in a body — validation", () => {
  it('a direct read', () => {
    expect(() => compileSource(`
@body = {
  k = c
  c *Integer = 5
  return k: k
}
`)).toThrow(/'c' is read before its declaration \(by 'k'\) — declare 'c' above it/);
  });

  it('a read in a local function the line calls', () => {
    expect(() => compileSource(`
@body = {
  f = () -> c
  x = f()
  c *Integer = 5
  return x: x
}
`)).toThrow(/'c' is read before its declaration \(by 'x', through 'f'\)/);
  });

  it('a read in a nested block', () => {
    expect(() => compileSource(`
@body = (n Integer) -> {
  if (n > 0) {
    y = c + n
    c *Integer = 2
    return y: y
  }
  return y: 0
}
`)).toThrow(/'c' is read before its declaration \(by 'y'\)/);
  });

  it('a read in the parallel assignment that declares it', () => {
    expect(() => compileSource(`
@body = {
  c *Integer, k = 5, c
  return k: k
}
`)).toThrow(/'c' is read before its declaration \(by 'c, k'\)/);
  });

  it('a local function that refers to a later cell, called below it, is fine', () => {
    expect(() => compileSource(`
@body = {
  f = () -> c
  c *Integer = 5
  return x: f()
}
`)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// A class whose construction reads cells of the actor around it declared below the
// line that makes it isn't waited for. Its reads are messages to that actor, so they
// wait for those cells' lines; the block goes on, and its end waits for the class.
// What's sent to the child waits behind its construction, so using it above those
// lines is an error.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a class constructed before a cell its construction reads — validation', () => {
  it('using the child above that cell', () => {
    expect(() => compileSource([
      'Outer = () -> *{',
      '  Inner = () -> *{',
      '    seen Integer = late',
      '    @seen = () -> seen',
      '  }',
      '  i = Inner()',
      '  v Integer = i.seen()',
      '  late *Integer = 7',
      '  @x = () -> v',
      '}',
      '@v = () -> 1',
      '',
    ].join('\n'))).toThrow(/'i' is used before 'late' is declared, and its construction reads 'late' \(by 'v'\) — use 'i' below 'late'/);
  });

  it('using it through a function the block calls', () => {
    expect(() => compileSource('W = () -> *{\n  s Integer = total\n  @s = () -> s\n}\nkid = W()\nask = { return kid.s() }\nn Integer = ask()\ntotal *Integer = 4\n@v = () -> n\n'))
      .toThrow(/'kid' is used before 'total' is declared, and its construction reads 'total' \(by 'n', through 'ask'\)/);
  });

  it('constructed through a function, it is waited for, so the read is an error', () => {
    expect(() => compileSource('W = () -> *{\n  s Integer = total\n  @s = () -> s\n}\nmk = { return W() }\nkid = mk()\ntotal *Integer = 4\n@v = () -> 1\n'))
      .toThrow(/'total' is read before its declaration \(by 'kid', through 'mk' → 'W'\)/);
  });

  it("its arguments are read on the spot", () => {
    expect(() => compileSource('W = (n Integer) -> *{\n  s Integer = total + n\n  @s = () -> s\n}\nkid = W(late)\ntotal *Integer = 4\nlate *Integer = 1\n@v = () -> 1\n'))
      .toThrow(/'late' is read before its declaration \(by 'kid'\)/);
  });
});

describe('a class constructed before a cell its construction reads', () => {
  const script = `
    Outer = () -> *{
      Inner = () -> *{
        seen Integer = late + 1
      }
      i = Inner()
      late *Integer = 7
      after Integer = late * 10
    }
    W = () -> *{
      s Integer = total * 2
    }
    kid = W()
    total *Integer = 4
    o = Outer()
  `;

  it("reads the cell's value from its line", async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~seen', target: '~o ~i' }, fr: 't' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 't' } },
    );
  });

  it('the block goes on past it', async () => {
    await expectBehavior(script,
      { input: { id: '2', test: { get: '~after', target: '~o' }, fr: 't' } },
      { output: { id: '2', re: 70, ty: 'Integer', to: 't' } },
    );
  });

  it("a class of the file reading the file actor's cell", async () => {
    await expectBehavior(script,
      { input: { id: '3', test: { get: '~s', target: '~kid' }, fr: 't' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 't' } },
    );
  });
});

describe('a class two levels down reading a later cell', () => {
  const script = `
    Outer = () -> *{
      Inner = () -> *{
        Deep = () -> *{
          d Integer = late
        }
        dd = Deep()
      }
      i = Inner()
      late *Integer = 7
    }
    o = Outer()
  `;

  it('waits for the cell two actors up', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~d', target: '~o ~i ~dd' }, fr: 't' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 't' } },
    );
  });
});

describe('a read below its declaration', () => {
  const script = `
    a *Integer = 1
    b Integer = a + 1
    f = (n Integer) -> n + late
    late *Integer = 10
    c Integer = f(b)
    @b = () -> b
    @c = () -> c
    @f = { return f(0) }
  `;

  it('reads the declared value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'b', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 2, to: 'c' } },
    );
  });

  it('a call below every cell it reads', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'c', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 12, to: 'c' } },
    );
  });

  it('a function declared above the cell it reads, called after construction', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'f', fr: 'c' } },
      { output: { id: '3', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
