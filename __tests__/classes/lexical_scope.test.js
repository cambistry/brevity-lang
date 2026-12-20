import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Lexical scope: an inner scope reaches every name of every scope lexically
// containing it — public (`@x`), protected (bare `x`) and private (`#x`) — and
// interacts with it directly: read, write (`*` cells only), call, subscribe. No
// exceptions by visibility or by kind of inner scope.
// See notes/private-names-lexical-2026-11-16.md.
//
// The matrix is crossed pairwise: every inner scope meets every name kind and
// visibility, and each containing scope meets every inner scope, with the
// operation varied across them. Each handler sums one row, so a value names its
// row: reads are 1 + 2 + 4 (`@pc`, `c`, `k`), calls 8 + 16 + 32 (`@pf`, `f`,
// `#f`), calls with args 64 + 128 + 256 (`@pg`, `g`, `#g`).
//
// Private cells and constants outside a function body don't parse yet (the
// private-values ticket); their cases join the matrix when it lands.
// ═══════════════════════════════════════════════════════════════════════════════

// ── The file actor contains it ──────────────────────────────────────────────

const fileScript = String.raw`
  @pc *Integer = 1
  c *Integer = 2
  k = 4
  @pf = () -> 8
  f = () -> 16
  #f = () -> 32
  @pg = (n Integer) -> n + 64
  g = (n Integer) -> n + 128
  #g = (n Integer) -> n + 256
  @pw! = { @pc <- @pc + 1000 }
  w! = { c <- c + 1000 }
  #w! = { c <- c + 2000 }
  last *Integer = 0

  \ A function-local function, plain and private.
  @localRead = {
    h = () -> @pc + c + k
    x Integer = h()
    return x
  }
  @localCall = {
    #h = (z Integer) -> @pf() + f() + #f() + z
    x Integer = #h(0)
    return x
  }
  @localArgs = {
    h = (z Integer) -> @pg(z) + g(z) + #g(z)
    x Integer = h(0)
    return x
  }
  @localWrite! = {
    h! = () -> { c <- c + 1 }
    h!()
  }
  @localWriter! = {
    h! = () -> { w!() }
    h!()
  }
  \ A function inside a function inside a function.
  @nestedRead = {
    h = () -> {
      i = () -> @pc + c + k
      return i()
    }
    x Integer = h()
    return x
  }
  @nestedCall = {
    h = () -> {
      #i = () -> @pf() + f() + #f()
      return #i()
    }
    x Integer = h()
    return x
  }
  \ A lambda passed to 'over' and 'reduce'.
  @overRead = {
    xs List[Integer] = over([0]) (z Integer) -> { z + @pc + c + k }
    x Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
    return x
  }
  @reduceCall = {
    x Integer = reduce(0, [0]) (a Integer, b Integer) -> { a + b + @pf() + f() + #f() }
    return x
  }
  @overArgs = {
    xs List[Integer] = over([0]) (z Integer) -> { @pg(z) + g(z) + #g(z) }
    x Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
    return x
  }
  \ A branch and a loop.
  @branchRead = {
    if c > 0 {
      x Integer = @pc + c + k
      return x
    }
    return 0
  }
  @branchCall = {
    if c > 0 {
      x Integer = @pf() + f() + #f()
      return x
    }
    return 0
  }
  @loopArgs = {
    x *Integer = 0
    i *Integer = 0
    repeat while i < 1 {
      x <- x + @pg(0) + g(0) + #g(0)
      i <- i + 1
    }
    return x
  }
  @loopWrite! = {
    i *Integer = 0
    repeat while i < 2 {
      c <- c + 1
      i <- i + 1
    }
  }
  @branchWriter! = {
    if c > 0 { #w!() }
  }
  \ Subscribing, from the actor's own handler and from a local function.
  @subscribe. = { sub c, (v Integer) -> { last <- v + k } }
  @subscribeLocal. = {
    h. = () -> { sub @pc, (v Integer) -> { last <- v + f() } }
    h.()
  }

  \ A class, at depth 1 and 2.
  @C1 = () -> *{
    @read = () -> @pc + c + k
    @call = { x Integer = @pf() + f() + #f(); return x }
    @args = { x Integer = @pg(0) + g(0) + #g(0); return x }
    @write! = { c <- c + 1 }
    @writer! = { #w!() }
    @lambda = {
      h = () -> @pc + c + k + @pf() + f() + #f()
      x Integer = h()
      return x
    }
  }
  @C2 = () -> *{
    D = () -> *{
      @read = () -> @pc + c + k
      @call = { x Integer = @pf() + f() + #f(); return x }
      @args = { x Integer = @pg(0) + g(0) + #g(0); return x }
    }
    @read = { d = D(); x Integer = d.read(); return x }
    @call = { d = D(); x Integer = d.call(); return x }
    @args = { d = D(); x Integer = d.args(); return x }
  }
  \ A constructor block, and a param's default.
  @K = () -> *{
    s Integer = @pc + c + k
    t Integer = @pf() + f() + #f()
    @s = () -> s
    @t = () -> t
  }
  @P = (v Integer = @pg(0) + g(0) + #g(0)) -> *{
    @v = () -> v
  }
  \ A class block's nested 'new': its constructor block, methods and closures.
  @B = actor {
    new = () -> *{
      s Integer = @pc + c + k
      @s = () -> s
      @call = { x Integer = @pf() + f() + #f(); return x }
      @closure = {
        h = () -> @pg(0) + g(0) + #g(0)
        x Integer = h()
        return x
      }
    }
  }
`;

describe('the file actor contains it — a function-local function', () => {
  it('reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'localRead', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
  it('calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'localCall', fr: 'c' } },
      { output: { id: '1', re: 56, ty: 'Integer', to: 'c' } },
    );
  });
  it('calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'localArgs', fr: 'c' } },
      { output: { id: '1', re: 448, ty: 'Integer', to: 'c' } },
    );
  });
  it('writes', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'localWrite!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 't' } },
    );
  });
  it('calls a writing function', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'localWriter!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 1002, ty: 'Integer', to: 't' } },
    );
  });
  it('nested: reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'nestedRead', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
  it('nested: calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'nestedCall', fr: 'c' } },
      { output: { id: '1', re: 56, ty: 'Integer', to: 'c' } },
    );
  });
  it('subscribes', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'subscribeLocal.', fr: 'c' } },
      { input: { id: '2', test: { get: '~last' }, fr: 't' } },
      { output: { id: '2', re: 17, ty: 'Integer', to: 't' } },
    );
  });
});

describe('the file actor contains it — a lambda', () => {
  it('in `over`: reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'overRead', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
  it('in `reduce`: calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'reduceCall', fr: 'c' } },
      { output: { id: '1', re: 56, ty: 'Integer', to: 'c' } },
    );
  });
  it('in `over`: calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'overArgs', fr: 'c' } },
      { output: { id: '1', re: 448, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('the file actor contains it — a branch and a loop', () => {
  it('a branch reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'branchRead', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
  it('a branch calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'branchCall', fr: 'c' } },
      { output: { id: '1', re: 56, ty: 'Integer', to: 'c' } },
    );
  });
  it('a loop calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'loopArgs', fr: 'c' } },
      { output: { id: '1', re: 448, ty: 'Integer', to: 'c' } },
    );
  });
  it('a loop writes', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'loopWrite!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 't' } },
    );
  });
  it('a branch calls a writing function', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'branchWriter!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 2002, ty: 'Integer', to: 't' } },
    );
  });
});

describe('the file actor contains it — a subscribe callback', () => {
  it('reads a constant', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: 'subscribe.', fr: 'c' } },
      { input: { id: '2', test: { get: '~last' }, fr: 't' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 't' } },
    );
  });
});

describe('the file actor contains it — a class', () => {
  it('depth 1: reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'read', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C1:1' } },
    );
  });
  it('depth 1: calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'call', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':C1:1' } },
    );
  });
  it('depth 1: calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'args', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C1:1' } },
    );
  });
  it('depth 1: a lambda in a method', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'lambda', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: 63, ty: 'Integer', to: 'c', fr: ':C1:1' } },
    );
  });
  it('depth 1: writes', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'write!', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1:1' } },
      { input: { id: '3', test: { get: '~c' }, fr: 't' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 't' } },
    );
  });
  it('depth 1: calls a writing function', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C1', fr: 'c' } },
      { output: { id: '1', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1' } },
      { input: { id: '2', op: 'writer!', to: ':C1:1', fr: 'c' } },
      { output: { id: '2', re: '#<:C1:1>', ty: ':C1', to: 'c', fr: ':C1:1' } },
      { input: { id: '3', test: { get: '~c' }, fr: 't' } },
      { output: { id: '3', re: 2002, ty: 'Integer', to: 't' } },
    );
  });
  it('depth 2: reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C2', fr: 'c' } },
      { output: { id: '1', re: '#<:C2:1>', ty: ':C2', to: 'c', fr: ':C2' } },
      { input: { id: '2', op: 'read', to: ':C2:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C2:1' } },
    );
  });
  it('depth 2: calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C2', fr: 'c' } },
      { output: { id: '1', re: '#<:C2:1>', ty: ':C2', to: 'c', fr: ':C2' } },
      { input: { id: '2', op: 'call', to: ':C2:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':C2:1' } },
    );
  });
  it('depth 2: calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':C2', fr: 'c' } },
      { output: { id: '1', re: '#<:C2:1>', ty: ':C2', to: 'c', fr: ':C2' } },
      { input: { id: '2', op: 'args', to: ':C2:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C2:1' } },
    );
  });
});

describe('the file actor contains it — a constructor block and a param default', () => {
  it('a constructor block reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':K', fr: 'c' } },
      { output: { id: '1', re: '#<:K:1>', ty: ':K', to: 'c', fr: ':K' } },
      { input: { id: '2', op: 's', to: ':K:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':K:1' } },
    );
  });
  it('a constructor block calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':K', fr: 'c' } },
      { output: { id: '1', re: '#<:K:1>', ty: ':K', to: 'c', fr: ':K' } },
      { input: { id: '2', op: 't', to: ':K:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':K:1' } },
    );
  });
  it('a param default calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':P', fr: 'c' } },
      { output: { id: '1', re: '#<:P:1>', ty: ':P', to: 'c', fr: ':P' } },
      { input: { id: '2', op: 'v', to: ':P:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':P:1' } },
    );
  });
});

describe('the file actor contains it — a class block\'s nested `new`', () => {
  it('its constructor block reads', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 's', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a method calls', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'call', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a closure in a method calls with args', async () => {
    await expectBehavior(fileScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'closure', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
});

// ── A class contains it ──────────────────────────────────────────────────────

// Also the script of a class block and of a class subscribing to its file's cells.

const classScript = String.raw`
  @C = () -> *{
    @pc *Integer = 1
    c *Integer = 2
    k = 4
    @pf = () -> 8
    f = () -> 16
    #f = () -> 32
    @pg = (n Integer) -> n + 64
    g = (n Integer) -> n + 128
    #g = (n Integer) -> n + 256
    w! = { c <- c + 1000 }
    last *Integer = 0

    @readC = { return c }
    @readLast = { return last }

    @localRead = {
      h = () -> @pc + c + k
      x Integer = h()
      return x
    }
    @localCall = {
      #h = (z Integer) -> @pf() + f() + #f() + z
      x Integer = #h(0)
      return x
    }
    @nestedArgs = {
      h = () -> {
        i = () -> @pg(0) + g(0) + #g(0)
        return i()
      }
      x Integer = h()
      return x
    }
    @localWriter! = {
      h! = () -> { w!() }
      h!()
    }
    @overRead = {
      xs List[Integer] = over([0]) (z Integer) -> { z + @pc + c + k }
      x Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
      return x
    }
    @reduceCall = {
      x Integer = reduce(0, [0]) (a Integer, b Integer) -> { a + b + @pf() + f() + #f() }
      return x
    }
    @branchArgs = {
      if c > 0 {
        x Integer = @pg(0) + g(0) + #g(0)
        return x
      }
      return 0
    }
    @loopWrite! = {
      i *Integer = 0
      repeat while i < 2 {
        c <- c + 1
        i <- i + 1
      }
    }
    @subscribe. = { sub c, (v Integer) -> { last <- v + k } }
    @subscribePublic. = { sub @pc, (v Integer) -> { last <- v + f() } }

    \ A class inside it, at depth 1 and 2; a constructor block; a param default.
    D = () -> *{
      @read = () -> @pc + c + k
      @call = { x Integer = @pf() + f() + #f(); return x }
      @write! = { c <- c + 1 }
      E = () -> *{
        @args = { x Integer = @pg(0) + g(0) + #g(0); return x }
      }
      @deep = { e = E(); x Integer = e.args(); return x }
    }
    K = () -> *{
      s Integer = @pc + c + k
      @s = () -> s
    }
    P = (v Integer = @pg(0) + g(0) + #g(0)) -> *{
      @value = () -> v
    }
    @viaRead = { d = D(); x Integer = d.read(); return x }
    @viaCall = { d = D(); x Integer = d.call(); return x }
    @viaDeep = { d = D(); x Integer = d.deep(); return x }
    @viaWrite! = { d = D(); d.write!() }
    @viaCtor = { q = K(); x Integer = q.s(); return x }
    @viaDefault = { q = P(); x Integer = q.value(); return x }
  }

  @B = actor {
    @pc *Integer = 1
    c *Integer = 2
    k = 4
    @pf = () -> 8
    f = () -> 16
    #f = () -> 32
    @pg = (n Integer) -> n + 64
    g = (n Integer) -> n + 128
    #g = (n Integer) -> n + 256
    w! = { c <- c + 1000 }

    @readC = { return c }

    new = () -> *{
      s Integer = @pc + c + k
      @s = () -> s
      @read = () -> @pc + c + k
      @call = { x Integer = @pf() + f() + #f(); return x }
      @closure = {
        h = () -> @pg(0) + g(0) + #g(0)
        x Integer = h()
        return x
      }
      @overRead = {
        xs List[Integer] = over([0]) (z Integer) -> { z + @pc + c + k }
        x Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
        return x
      }
      @branchCall = {
        if c > 0 {
          x Integer = @pf() + f() + #f()
          return x
        }
        return 0
      }
      @write! = { c <- c + 1 }
      @writer! = { w!() }
    }
  }

  c *Integer = 1
  @p *Integer = 10

  @Watcher = () -> *{
    seenC *Integer = 0
    seenP *Integer = 0

    Inner = () -> *{
      deep *Integer = 0
      mine *Integer = 0
      @watch. = { sub c, (v Integer) -> { deep <- v } }
      @watchMine. = { sub seenC, (v Integer) -> { mine <- v } }
      @deep = { return deep }
      @mine = { return mine }
    }
    inner = Inner()

    @watchC. = { sub c, (v Integer) -> { seenC <- v } }
    @watchP. = { sub @p, (v Integer) -> { seenP <- v } }
    @watchDeep. = { inner.watch()... }
    @watchMine. = { inner.watchMine()... }
    @mine = {
      x Integer = inner.mine()
      return x
    }
    @setSeen! = { seenC <- 5 }
    @seenC = { return seenC }
    @seenP = { return seenP }
    @deep = {
      x Integer = inner.deep()
      return x
    }
  }

  @bumpC! = { c <- c + 1 }
  @bumpP! = { @p <- @p + 1 }
`;

describe('a class contains it — a function-local function, a lambda, a branch and a loop', () => {
  it('a local function reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'localRead', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a private local function calls', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'localCall', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('nested local functions call with args', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'nestedArgs', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a local function calls a writing function', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'localWriter!', to: ':C:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c', fr: ':C:1' }) },
      { input: { id: '3', op: 'readC', to: ':C:1', fr: 'c' } },
      { output: { id: '3', re: 1002, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a lambda in `over` reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'overRead', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a lambda in `reduce` calls', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'reduceCall', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a branch calls with args', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'branchArgs', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a loop writes', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'loopWrite!', to: ':C:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c', fr: ':C:1' }) },
      { input: { id: '3', op: 'readC', to: ':C:1', fr: 'c' } },
      { output: { id: '3', re: 4, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
});

describe('a class contains it — a subscribe callback', () => {
  it('subscribes to a protected cell and reads a constant', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'subscribe.', to: ':C:1', fr: 'c' } },
      { input: { id: '3', op: 'readLast', to: ':C:1', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('runs again on a write to the cell', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'subscribe.', to: ':C:1', fr: 'c' } },
      { input: { id: '3', op: 'loopWrite!', to: ':C:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', to: 'c', fr: ':C:1' }) },
      { input: { id: '4', op: 'readLast', to: ':C:1', fr: 'c' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('subscribes to a public cell and calls a function', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'subscribePublic.', to: ':C:1', fr: 'c' } },
      { input: { id: '3', op: 'readLast', to: ':C:1', fr: 'c' } },
      { output: { id: '3', re: 17, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
});

describe('a class contains it — classes inside it', () => {
  it('depth 1 reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaRead', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('depth 1 calls', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaCall', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('depth 2 calls with args', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaDeep', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('depth 1 writes', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaWrite!', to: ':C:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c', fr: ':C:1' }) },
      { input: { id: '3', op: 'readC', to: ':C:1', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a constructor block reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaCtor', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
  it('a param default calls with args', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'viaDefault', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });
});

// ── A class block contains it ───────────────────────────────────────────────

describe('a class block contains it — its nested `new`', () => {
  it('the constructor block reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 's', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a method reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'read', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a method calls', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'call', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a closure in a method calls with args', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'closure', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 448, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a lambda in `over` reads', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'overRead', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a branch calls', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'branchCall', to: ':B:1', fr: 'c' } },
      { output: { id: '2', re: 56, ty: 'Integer', to: 'c', fr: ':B:1' } },
    );
  });
  it('a method writes', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'write!', to: ':B:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c', fr: ':B:1' }) },
      { input: { id: '3', op: 'readC', to: ':B', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', re: 3 }) },
    );
  });
  it('a method calls a writing function', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':B', fr: 'c' } },
      { output: { id: '1', re: '#<:B:1>', ty: ':B', to: 'c', fr: ':B' } },
      { input: { id: '2', op: 'writer!', to: ':B:1', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c', fr: ':B:1' }) },
      { input: { id: '3', op: 'readC', to: ':B', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', re: 1002 }) },
    );
  });
});

// ── A function body contains it ─────────────────────────────────────────────

const bodyScript = String.raw`
  @localRead = {
    c *Integer = 2
    k = 4
    #t Integer = 1
    h = () -> c + k + #t
    x Integer = h()
    return x
  }
  @privateRead = {
    #t Integer = 3
    return #t
  }
  @localCall = {
    f = () -> 16
    #f = () -> 32
    h = () -> f() + #f()
    x Integer = h()
    return x
  }
  @lambdaPrivate = {
    #g = (n Integer) -> n + 1
    h = () -> #g(2)
    x Integer = h()
    return x
  }
  @lambdaPrivateConst = {
    #t Integer = 3
    h = () -> #t + 1
    x Integer = h()
    return x
  }
  @nestedArgs = {
    g = (n Integer) -> n + 128
    #g = (n Integer) -> n + 256
    h = () -> {
      i = () -> g(0) + #g(0)
      return i()
    }
    x Integer = h()
    return x
  }
  @overRead = {
    c *Integer = 2
    k = 4
    xs List[Integer] = over([0]) (z Integer) -> { z + c + k }
    x Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
    return x
  }
  @reduceCall = {
    f = () -> 16
    #f = () -> 32
    x Integer = reduce(0, [0]) (a Integer, b Integer) -> { a + b + f() + #f() }
    return x
  }
  @branchRead = {
    c *Integer = 2
    #t Integer = 1
    if c > 0 {
      x Integer = c + #t
      return x
    }
    return 0
  }
  @loopWrite = {
    c *Integer = 2
    i *Integer = 0
    repeat while i < 2 {
      c <- c + 1
      i <- i + 1
    }
    return c
  }
  @localWrite = {
    c *Integer = 2
    h! = () -> { c <- c + 1 }
    h!()
    return c
  }

  \ Names reused where they may be (boundaries)
  n Integer = 1
  m *Integer = 10

  @C = (n Integer) -> *{
    @get = { return n }
  }

  bump = (m Integer) -> m + 1

  @R = () -> *{
    @shadow = (m Integer) -> {
      if m < 0 { return 0 }
      g = (x Integer) -> x + 1
      xs List[Integer] = over([1]) (z Integer) -> { z + m }
      y Integer = reduce(0, xs) (a Integer, b Integer) -> { a + b }
      return g(m) + m + y
    }
    @shadowNamed = (m: Integer) -> {
      g = (x Integer) -> x + 1
      return g(m)
    }
    q *Integer = 100
    S = () -> *{
      @shadow = (q Integer) -> {
        g = (x Integer) -> x + 1
        return g(q)
      }
    }
    @shadowInner = (n Integer) -> { s = S(); x Integer = s.shadow(n); return x }
  }
`;

describe('a function body contains it', () => {
  it('a local function reads a cell, a constant and a private constant', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'localRead', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
  it('a private constant reads in its own body', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'privateRead', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
  it('a local function calls local functions', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'localCall', fr: 'c' } },
      { output: { id: '1', re: 48, ty: 'Integer', to: 'c' } },
    );
  });
  it('a local function calls a private local function', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'lambdaPrivate', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
  it('a local function reads a private local constant', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'lambdaPrivateConst', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
  it('nested local functions call with args', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'nestedArgs', fr: 'c' } },
      { output: { id: '1', re: 384, ty: 'Integer', to: 'c' } },
    );
  });
  it('a lambda in `over` reads', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'overRead', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
  it('a lambda in `reduce` calls', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'reduceCall', fr: 'c' } },
      { output: { id: '1', re: 48, ty: 'Integer', to: 'c' } },
    );
  });
  it('a branch reads', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'branchRead', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
  it('a loop writes', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'loopWrite', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
  it('a local function writes', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: 'localWrite', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});

// Code that isn't lexically inside a scope doesn't reach its names, and says so; a
// name bound in a scope isn't bound again inside it. Each error names its boundary.
// The trailing constructor's cases, one per member kind, are in class_scope.test.js
// ('class scope — closure: the trailing constructor skips the class block'), the
// `.`/`::` sigil cases in the same file ('class scope — sigils after a dot'), and a
// block re-binding its own scope's local in if.test.js, repeat_while.test.js and
// function.test.js.
describe('boundaries', () => {
  it('a trailing constructor doesn\'t close over its class block', () => {
    expect(() => compileSource(`
      C = (seed Integer) -> *{
        @get = { return count }
      } ^ {
        count *Integer = 0
      }
    `)).toThrow("'count' is a member of the class 'C', and a trailing constructor doesn't close over its class block");
  });

  it('…nor does a subclass using its parent\'s class block', () => {
    expect(() => compileSource(`
      C = actor {
        count *Integer = 0
        new = (seed Integer) -> *{ @x = () -> 1 }
      }
      D = C ^ (n Integer) -> *{
        super(n)
        @get = { return count }
      }
    `)).toThrow("'count' is a member of the class 'C', and a subclass of 'C' doesn't close over its class block");
  });

  it('a subclass doesn\'t reach its parent\'s private names', () => {
    expect(() => compileSource(`
      A = () -> *{
        #secret = () -> 5
        @x = () -> 1
      }
      B = A ^ *{
        @get = { return #secret() }
      }
    `)).toThrow("Subclass 'B' cannot access private function '#secret' from superclass");
  });

  it('a file\'s `use` name isn\'t bound again in the file', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as { n () -> (Integer) }
      Svc = 3
    `)).toThrow("'Svc' is bound by 'use' in this file, so it can't be bound or assigned again here");
  });

  it('…nor inside it', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as { n () -> (Integer) }
      @go = {
        Svc = 3
        return 1
      }
    `)).toThrow("Cannot re-bind 'Svc' inside a function — it's bound in the enclosing scope, so use a new name");
  });

  it('an inner `use` name isn\'t bound again in its scope', () => {
    expect(() => compileSource(`
      @go = {
        use DB = "/db" as { n () -> (Integer) }
        DB = 3
        return 1
      }
    `)).toThrow("'DB' is bound by 'use DB = \"/db\" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here");
  });

  it('a handler doesn\'t bind a name of its file', () => {
    expect(() => compileSource(`
      k Integer = 5
      @h = {
        k = 2
        return k
      }
    `)).toThrow("Cannot re-bind 'k' inside a function — it's bound in the enclosing scope, so use a new name");
  });
});

// Where a name may be reused: a class's own name wins over an outer one, and a
// function's param may reuse an outer name, for that function's body.
describe('boundaries — a name reused where it may be', () => {
  it('a class\'s own param wins over the file\'s name', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':C', fr: 'c' } },
      { output: { id: '1', re: '#<:C:1>', ty: ':C', to: 'c', fr: ':C' } },
      { input: { id: '2', op: 'get', to: ':C:1', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c', fr: ':C:1' } },
    );
  });

  it('a function\'s param reuses the file\'s name', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', test: { op: { '~bump': 5 }, ty: 'Integer' }, fr: 't' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 't' } },
    );
  });

  it('a class function\'s param reuses the file\'s cell: in a guard, a local call, a lambda and a tail', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: '$new', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: { shadow: 5 }, ty: 'Integer', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 17, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('a class function\'s named param reuses the file\'s cell', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: '$new', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: { shadowNamed: { m: 5 } }, ty: { m: 'Integer' }, to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('a nested class function\'s param reuses its enclosing class\'s cell', async () => {
    await expectBehavior(bodyScript,
      { input: { id: '1', op: '$new', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: { shadowInner: 5 }, ty: 'Integer', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });
});

// A class subscribes to a cell of an actor it's declared in, as it reads one: it
// sees the current value, and each later write. (Private cells outside a function
// body don't parse yet; they join when they do.)
describe('a class subscribes to the cells of the actors it\'s declared in', () => {

  it('depth 1, a protected cell', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':Watcher', fr: 'c' } },
      { output: { id: '1', re: '#<:Watcher:1>', ty: ':Watcher', to: 'c', fr: ':Watcher' } },
      { input: { id: '2', op: 'watchC.', to: ':Watcher:1', fr: 'c' } },
      { input: { id: '3', op: 'seenC', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
      { input: { id: '4', op: 'bumpC!', fr: 'c' } },
      { output: { id: '4', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '5', op: 'seenC', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '5', re: 2, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
    );
  });

  it('depth 1, a public cell', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':Watcher', fr: 'c' } },
      { output: { id: '1', re: '#<:Watcher:1>', ty: ':Watcher', to: 'c', fr: ':Watcher' } },
      { input: { id: '2', op: 'watchP.', to: ':Watcher:1', fr: 'c' } },
      { input: { id: '3', op: 'seenP', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '3', re: 10, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
      { input: { id: '4', op: 'bumpP!', fr: 'c' } },
      { output: { id: '4', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '5', op: 'seenP', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '5', re: 11, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
    );
  });

  it('depth 2, a protected cell', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':Watcher', fr: 'c' } },
      { output: { id: '1', re: '#<:Watcher:1>', ty: ':Watcher', to: 'c', fr: ':Watcher' } },
      { input: { id: '2', op: 'watchDeep.', to: ':Watcher:1', fr: 'c' } },
      { input: { id: '3', op: 'deep', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
      { input: { id: '4', op: 'bumpC!', fr: 'c' } },
      { output: { id: '4', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '5', op: 'deep', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '5', re: 2, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
    );
  });

  it('depth 1, its enclosing class\'s protected cell', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$new', to: ':Watcher', fr: 'c' } },
      { output: { id: '1', re: '#<:Watcher:1>', ty: ':Watcher', to: 'c', fr: ':Watcher' } },
      { input: { id: '2', op: 'watchMine.', to: ':Watcher:1', fr: 'c' } },
      { input: { id: '3', op: 'mine', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '3', re: 0, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
      { input: { id: '4', op: 'setSeen!', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '4', re: '#<:Watcher:1>', ty: ':Watcher', to: 'c', fr: ':Watcher:1' } },
      { input: { id: '5', op: 'mine', to: ':Watcher:1', fr: 'c' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 'c', fr: ':Watcher:1' } },
    );
  });

  // From outside, a protected cell isn't there to subscribe to, and later writes
  // tell nobody.
  it('a protected cell refuses a subscribe from outside', async () => {
    await expectBehavior(classScript,
      { input: { id: '1', op: '$sub', to: ':~c', fr: 'c' } },
      { output: { id: '1', ex: { $sub: 'unhandled' }, to: 'c', fr: ':~c' } },
      { input: { id: '2', op: 'bumpC!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: '$sub', to: ':p', fr: 'c' } },
      { output: { id: '3', re: 10, ty: 'Integer', to: 'c', fr: ':p' } },
    );
  });
});
