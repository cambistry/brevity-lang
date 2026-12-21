import { expectBehavior, compileSource, createActor, expectActorBehavior } from '../helpers.js';
import { parseInterface } from '../../src/parser_interface.js';

// An op's signatures in a service document, at whichever address has it.
const opIn = (node, name) => node?.public?.[name]
  ?? Object.entries(node || {}).filter(([k]) => k.startsWith(':') || k === 'instance').map(([, n]) => opIn(n, name)).find(Boolean);

// ═══════════════════════════════════════════════════════════════════════════════
// A `!` function writes. Its return paths say what it yields: falling off the end
// returns self, `return v` returns v, and, with no type in its header, there is no tail return. A self-return
// is `{ re: '#<:>', ty: '*' }`, with the parent promoting the address.
// Design: notes/mutation-suffix-2026-10-31.md.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation and validation ───────────────────────────────────────────────

// A `!` function with no type in its header returns self: a final value would be discarded.
describe('! function — tail errors', () => {
  const discarded = "'@m!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it";

  it('a tail name is an error pointing at the type', () => {
    expect(() => compileSource(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       i }
    `)).toThrow(discarded);
  });

  it('a tail operator expression is an error', () => {
    expect(() => compileSource(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       i + 1 }
    `)).toThrow(discarded);
  });

  it('a tail literal is an error', () => {
    expect(() => compileSource(`
      acc *Integer = 0
      @m! = (i Integer) -> { acc <- i
       1 }
    `)).toThrow(discarded);
  });


  it('a value in an arrow body is a tail value', () => {
    expect(() => compileSource(`
      @m! = () -> 1
    `)).toThrow(discarded);
  });

  it('a tail value in an else branch is an error', () => {
    expect(() => compileSource(`
      acc *Integer = 0
      @m! = (i Integer) -> { if i == 0 { acc <- 1 } else { 0 } }
    `)).toThrow(discarded);
  });

  it('a value on one path and a fall-through on another is an error', () => {
    expect(() => compileSource(`
      acc *Integer = 0
      @m! = (i Integer) -> { if i == 0 { return i }
       acc <- i }
    `)).toThrow(/write 'return self'/);
  });
});

describe('self as a value — validation', () => {
  // The actor's own address, anywhere a value goes (notes/actors-not-classes-2026-11-18.md).
  it('is a value outside return position too', () => {
    expect(() => compileSource(`
      @go = { x = self
       return 1 }
    `)).not.toThrow();
    expect(() => compileSource(`
      @go = { return [self] }
    `)).not.toThrow();
  });

  it('can be one of several return values', () => {
    expect(() => compileSource(`
      @go = { return (self, 7) }
    `)).not.toThrow();
    expect(() => compileSource(`
      @go = { return self, 7 }
    `)).not.toThrow();
    expect(() => compileSource(`
      @go = { return (me: self, n: 7) }
    `)).not.toThrow();
  });
});

describe('<- as an expression — validation', () => {
  it('can\'t be a value on the right of `??`, which may not run', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @go! = { x Integer = a ?? (a <- 1)
       return x }
    `)).toThrow(/right of '\?\?'/);
  });

  it('the left side must be a cell', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @go = { x Integer = 1 + a <- 2
       return x }
    `)).toThrow(/left side of '<-' must be a cell/);
  });

  it('a non-cell target is an error', () => {
    expect(() => compileSource(`
      @go = (a Integer) -> { return a <- 2 }
    `)).toThrow(/only '\*Type' variables/);
  });
});

describe('! functions — runtime', () => {
  const script = String.raw`
    \ <- as a value
    a *Integer = 0
    b *Integer = 0
    @p *Integer = 0

    @ret! = { return a <- 5 }
    put! = (x Integer) : Integer -> {
      a <- x
      return x
    }
    @typedTail! = {
      g! = () : Integer -> { put!(8) }
      return g!()
    }
    @typedTailBound! = {
      g! = (x Integer) : Integer -> {
        b <- x
        put!(x + 1)
      }
      v Integer = g!(2)
      return v
    }
    @regroup! = {
      a <- (b <- 3)
      return (a, b)
    }
    @inList! = { return a <- 1, 2 }
    @chain! = { return a <- 1 <- 9 }
    @operand! = {
      x Integer = (a <- 4) + 1
      return x
    }
    @published! = { return @p <- 6 }
    @local = {
      c *Integer = 0
      return c <- 7
    }
    @branch! = (c Boolean) -> {
      x Integer = if (c) a <- 8 else 0
      return (x, a)
    }

    \ an anonymous function in a '=> (Integer)' slot
    run! = (f () => (Integer)) -> { return f() }
    @go! = {
      n Integer = run!(() -> {
        a <- 5
        v Integer = a + 1
        return v
      })
      return (n, a)
    }

    \ an untracked published cell, logged from a read-only function
    untracked @log *Text = ""
    untracked @write. = (m Text) -> { @log <- @log + m }
    @get = {
      @write("x")...
      return 1
    }

    \ ! function — return paths
    term Flag(untracked: Boolean)

    acc *Integer = 0
    held *Integer = 5
    log *Integer = 0

    bump! = (i Integer) -> { acc <- acc + i }

    next! = (v Integer) -> {
      log <- log * 10 + v
      return v
    }

    @inc! = (i Integer) -> { acc <- acc + i }

    @explicit! = (i Integer) -> {
      acc <- acc + i
      return self
    }

    @take! = {
      v Integer = acc
      acc <- 0
      return v
    }

    @guarded! = (i Integer) -> {
      if i == 0 { return }
      acc <- acc + i
    }

    @every! = (c Boolean) -> {
      if c {
        acc <- 1
        return self
      }
      return self
    }

    @either! = (c Boolean) -> {
      acc <- 1
      if c { return acc }
      return self
    }

    @tailIf! = (c Boolean) -> {
      if c {
        acc <- 1
        bump!(2)
      }
    }

    @branches! = (c Integer) -> {
      if c == 1 {
        acc <- 10
      } else if c == 2 {
        acc <- 20
      } else {
        acc <- 30
      }
    }

    @arrow! = (i Integer) -> acc <- acc + i

    @lineal! = () -->
      acc <- acc + 1
    end @lineal!

    @valueBranch! = (c Boolean) -> {
      if c {
        acc <- 1
        return acc
      }
      return 0
    }

    @total = { return acc }

    @viaPrivate! = {
      bump!(1)
      bump!(2)
      return acc
    }

    @me = { self }
    @meExplicit = { return self }

    @same = { return 1 }
    @same! = { acc <- 2 }

    @notEqual = (n Integer) -> {
      r Boolean = n!=1
      return r
    }

    @keyReply = { return untracked: 1 }

    @keyParam = (untracked: u Integer) -> { return u }

    keyed = (untracked: u Integer) -> { return u }

    @keyArg = {
      v Integer = keyed(untracked: 2)
      return v
    }

    @keyField = {
      f Flag = Flag(untracked: true)
      v Boolean = f.untracked
      return v
    }

    @stays! = {
      a <- held <- 9
      return a, held
    }

    @ordered! = {
      a <- next!(1) <- next!(2)
      return log
    }

    @whole! = {
      a <- a + 1 * 3
      return a
    }

    runEach! = (f (Integer) => ()) -> { f(2) }

    @passes! = {
      runEach!(&bump!)
      return acc
    }

    @localCell = {
      m *Integer = 0
      m <- 2
      return m
    }

    @passesToOver! = {
      r List[Integer] = over([1, 2], &next!)
      return r, log
    }

    @selfCalls! = {
      @inc!(1)
      @inc!(2)
      return acc as Integer
    }

    @selfCallValue! = {
      @inc!(4)
      v Integer = @take!()
      return v, acc
    }

    @selfCallRead = {
      v Integer = @total()
      return v
    }

    @selfCallReturned = { return @total() as Integer }

    #hit! = (i Integer) -> { acc <- acc + i }

    @hashCall! = {
      #hit!(2)
      #hit!(3)
      return acc
    }

    #plain = { return 8 }

    @hashReturned = { return #plain() as Integer }

    @builtinReturned = { return Text.upper("hi") as Text }

    @selfChain! = {
      @inc!(1).explicit!(2)
      return acc
    }

    @privateChain! = {
      bump!(1).inc!(2)
      return acc
    }

    @chainValue! = {
      v Integer = bump!(4).total()
      return v
    }

    @chainMember! = {
      v Integer = bump!(5).total
      return v
    }

    @chainReturned! = { return @inc!(1).inc!(2).total() as Integer }

    @chainTail! = { @inc!(1).inc!(2) }

    @shadowsEarly = { return first(1) as Integer }

    first = (i Integer) -> { return i + 10 }

    @shadowsLate = { return first(2) as Integer }

    \ a writing type field
    term Act(Integer, run!: (value: Integer) => (out: Integer))

    @go5! = (a: Act) -> {
      (arg) = ...a
      out: Integer = a.run!(arg)
      return result: out
    }
  `;

  it.each([
    ['ret!', 5, 'Integer'],
    ['regroup!', [3, 3], ['Integer', 'Integer']],
    ['inList!', [1, 2], ['Integer', 'Integer']],
    ['chain!', 9, 'Integer'],
    ['operand!', 5, 'Integer'],
    ['published!', 6, 'Integer'],
    ['local', 7, 'Integer'],
  ])('%s yields the cell\'s new value', async (op, re, ty) => {
    await expectBehavior(script,
      { input: { id: '1', op, fr: 'c' } },
      { output: { id: '1', re, 'ty': ty, to: 'c' } },
    );
  });

  it('<- as a value — a write in an `if` branch runs only on that branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'branch!': true }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [8, 8], 'ty': ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { 'branch!': false }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [0, 8], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  // ── Runtime ──────────────────────────────────────────────────────────────────

  it('a typed `!` local function replies its last value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedTail!', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed `!` local function replies its last value, after a write, bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedTailBound!', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('an anonymous function in a `=> (Integer)` slot — writes, and returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go!', fr: 'c' } },
      { output: { id: '1', re: [6, 5], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('an untracked published cell, logged from a read-only function — takes the write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', re: 1, 'ty': 'Integer', to: 'c' } },
      { input: { id: '2', test: { get: 'log' }, fr: 't' } },
      { output: { id: '2', re: 'x', 'ty': 'Text', to: 't' } },
    );
  });

  it('! function — return paths — falling off the end returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inc!': 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — the write takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inc!': 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'inc!': 2 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '3', re: 7, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — `return self` returns self, even when it is the only path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'explicit!': 5 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — `return v` returns v', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inc!': 3 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'take!', fr: 'c' } },
      { output: { id: '2', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — a bare `return` exits as falling off the end does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'guarded!': 0 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 0, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — every path may return self explicitly, and a write in a returning branch takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'every!': true }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 1, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — value on one path, explicit self on another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'either!': true }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, 'ty': 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'either!': false }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — a write and a call in a tail `if` take effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'tailIf!': true }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 3, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — a tail `if` not taken returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'tailIf!': false }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 0, 'ty': 'Integer', to: 't' } },
    );
  });

  it.each([[1, 10], [2, 20], [3, 30]])('a tail `if`/`else if`/`else` takes one branch: %i', async (c, expected) => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'branches!': c }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: expected, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — a final write in arrow form is a statement', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'arrow!': 2 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 2, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — a lineal `!` function returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lineal!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — a write in a value-returning branch takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'valueBranch!': true }, 'ty': 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, 'ty': 'Integer', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 1, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — a private `!` function runs, called with its bang', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaPrivate!', fr: 'c' } },
      { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — a bare tail `self` in a read-only function is an ordinary tail return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'me', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — `return self` in a read-only function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'meExplicit', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — `foo` and `foo!` are distinct', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'same', fr: 'c' } },
      { output: { id: '1', re: 1, 'ty': 'Integer', to: 'c' } },
      { input: { id: '2', op: 'same!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('! function — return paths — `!=` is still not-equal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { notEqual: 2 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: true, 'ty': 'Boolean', to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a reply key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyReply', fr: 'c' } },
      { output: { id: '1', re: { untracked: 1 }, 'ty': { untracked: 'Integer' }, to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a param key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { keyParam: { untracked: 3 } }, 'ty': { untracked: 'Integer' }, fr: 'c' } },
      { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a named argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyArg', fr: 'c' } },
      { output: { id: '1', re: 2, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a type field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyField', fr: 'c' } },
      { output: { id: '1', re: true, 'ty': 'Boolean', to: 'c' } },
    );
  });

  it('! function — return paths — a `<-` chain stays on its target: a ends up holding c, b is only read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'stays!', fr: 'c' } },
      { output: { id: '1', re: [9, 5], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — every link of a `<-` chain runs, in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ordered!', fr: 'c' } },
      { output: { id: '1', re: 12, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — the right side of `<-` takes a whole expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole!', fr: 'c' } },
      { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `&name!` passes a `!` function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'passes!', fr: 'c' } },
      { output: { id: '1', re: 2, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `return` on a local cell returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localCell', fr: 'c' } },
      { output: { id: '1', re: 2, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `&name!` works with `over`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'passesToOver!', fr: 'c' } },
      { output: { id: '1', re: [[1, 2], 12], 'ty': [['%t', 'List', ['Integer', 'Integer']], 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `#x!(…)` self-calls run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hashCall!', fr: 'c' } },
      { output: { id: '1', re: 5, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `return #x()` returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hashReturned', fr: 'c' } },
      { output: { id: '1', re: 8, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — `return` takes a bare builtin', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'builtinReturned', fr: 'c' } },
      { output: { id: '1', re: 'HI', 'ty': 'Text', to: 'c' } },
    );
  });

  it('! function — return paths — `@x(…)` self-calls run in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'selfCalls!', fr: 'c' } },
      { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — a `@x!(…)` self-call yields its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'selfCallValue!', fr: 'c' } },
      { output: { id: '1', re: [4, 0], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a `@x(…)` self-call reads', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inc!': 3 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'selfCallRead', fr: 'c' } },
      { output: { id: '2', re: 3, 'ty': 'Integer', to: 'c' } },
      { input: { id: '3', op: 'selfCallReturned', fr: 'c' } },
      { output: { id: '3', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it.each([
    ['selfChain!', 3],
    ['privateChain!', 3],
    ['chainValue!', 4],
    ['chainMember!', 5],
    ['chainReturned!', 3],
  ])('a chain from a call on this actor: %s', async (op, expected) => {
    await expectBehavior(script,
      { input: { id: '1', op, fr: 'c' } },
      { output: { id: '1', re: expected, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('! function — return paths — a chain in tail position returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'chainTail!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~acc' }, fr: 't' } },
      { output: { id: '2', re: 3, 'ty': 'Integer', to: 't' } },
    );
  });

  it('! function — return paths — a function named like a builtin shadows it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shadowsEarly', fr: 'c' } },
      { output: { id: '1', re: 11, 'ty': 'Integer', to: 'c' } },
      { input: { id: '2', op: 'shadowsLate', fr: 'c' } },
      { output: { id: '2', re: 12, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a writing type field — is invoked at the address it holds', async () => {
    await expectBehavior(script,
      { input: { id: '50', op: { 'go5!': { a: [200, { 'run!': '#<caller:cb>' }] } }, 'ty': { a: ':Act' }, fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: { cb: 200 }, to: 'caller:cb' }) },
      { input: { id: '1', re: { out: 999 }, 'ty': { out: 'Integer' } } },
      { output: expect.objectContaining({ id: '50', re: { result: 999 }, 'ty': { result: 'Integer' }, to: 'caller' }) },
    );
  });
});

describe('chains — validation', () => {
  describe('from a call on this actor', () => {
    it('accepts a private head', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).add!(2)
        }
      `)).not.toThrow();
    });

    it('accepts a public head', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          @add!(1).add!(2)
        }
      `)).not.toThrow();
    });

    it('accepts a value at the end', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = bump!(1).total()
          return v
        }
      `)).not.toThrow();
    });

    it('accepts a member read at the end', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = bump!(1).total
          return v
        }
      `)).not.toThrow();
    });

    it('accepts a returned chain', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          return bump!(1).add!(2).total()
        }
      `)).not.toThrow();
    });

    it('a head that returns a value can\'t be chained on', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = @pop!().total()
          return v
        }
      `)).toThrow(/'@pop!' returns a value here.*bind it first/);
    });

    it('a member must be public', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).hidden!()
        }
      `)).toThrow(/'hidden!' isn't a public function/);
    });

    it('a member must exist', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).nope!()
        }
      `)).toThrow(/'nope!' isn't a public function/);
    });

    it('must be a whole value, not an operand', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          v Integer = 1 + bump!(1).total()
          return v
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('must be a whole value, not a condition', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          if bump!(1).total() == 1 { a <- 2 }
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('must be a whole value, not a loop condition', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          repeat while bump!(1).total() == 1 { a <- 2 }
        }
      `)).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('a local function can\'t start one', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          f! = { a <- 1 }
          f!().add!(1)
        }
      `)).toThrow(/can't start from 'f!/);
    });

    it('its effect counts', () => {
      expect(() => compileSource(`
        a *Integer = 0
        @add! = { a <- 1 }
        @total = { return a }
        @go = { return @add!().total() }
      `)).toThrow(/'@go' writes/);
    });

    it('a discarded read at the end is reported', () => {
      expect(() => compileSource(`
        a *Integer = 0
        bump! = (i Integer) -> { a <- a + i }
        @add! = (i Integer) -> { a <- a + i }
        @pop! = {
          a <- 0
          return a
        }
        hidden! = { a <- 1 }
        @total = { return a }
        @go! = {
          bump!(1).total()
        }
      `)).toThrow(/The value of '@total\(\)' is discarded/);
    });
  });

  it('a value-returning `!` call on a new actor can\'t be chained on', () => {
    expect(() => compileSource(`
      term Item(name: Text)
      C = () -> *{
        n *Integer = 0
        @pop! = {
          n <- n + 1
          return Item(name: "x")
        }
      }

            @go = {
              n Text = C().pop!().name
              return n
            }
    `)).toThrow(/returns a value here.*bind it first/);
  });

  it('a value-returning `!` call on a held actor can\'t be chained on', () => {
    expect(() => compileSource(`
      term Item(name: Text)
      C = () -> *{
        n *Integer = 0
        @pop! = {
          n <- n + 1
          return Item(name: "x")
        }
      }

            @go = {
              c = C()
              n Text = c.pop!().name
              return n
            }
    `)).toThrow(/returns a value here.*bind it first/);
  });
});

describe('a `!` function by name', () => {
  it('`&name!` is the reference form', () => {
    expect(() => compileSource(`
      x *Integer = 0
      bump! = { x <- 1 }
      run! = (f () => ()) -> { f() }
      @go! = {
        run!(&bump!)
        return x
      }
    `)).not.toThrow();
  });

  it('a bare name asks for `&`', () => {
    expect(() => compileSource(`
      x *Integer = 0
      bump! = { x <- 1 }
      run! = (f () => ()) -> { f() }
      @go! = {
        run!(bump!)
        return x
      }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a return', () => {
    expect(() => compileSource(`
      x *Integer = 0
      bump! = { x <- 1 }
      run = (f () -> ()) -> { return f() }
      @go = { return run(bump!) }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a function named like a builtin', () => {
    expect(() => compileSource(`
      x *Integer = 0
      bump! = { x <- 1 }
      take = (f () -> ()) -> { f() }
      @go = {
        take(bump!)
        return 1
      }
    `)).toThrow(/use &bump! to pass by reference/);
  });

  it('`&a!=b` is still not-equal', () => {
    expect(() => compileSource(`
      f = { return 1 }
      @go = {
        r Boolean = &f!=&f
        return r
      }
    `)).not.toThrow();
  });

  it('taking a reference to a writer counts as a write', () => {
    expect(() => compileSource(`
      x *Integer = 0
      next! = (i Integer) -> {
        x <- i
        return i
      }
      @go = {
        r List[Integer] = over([1], &next!)
        return r
      }
    `)).toThrow(/'@go' writes \(&next!\)/);
  });

  it('a `!` function on a `#` name is passed the same way', () => {
    expect(() => compileSource(`
      x *Integer = 0
      #hit! = { x <- 1 }
      @go! = {
        #hit!()
        return x
      }
    `)).not.toThrow();
  });

  describe('in a `->` slot', () => {
    const rejected = /takes a read-only function here, but '&\S+' writes/;

    it('rejects a `!` function', () => {
      expect(() => compileSource(`
        x *Integer = 0
        bump! = { x <- 1 }
        take = (f () -> ()) -> { f() }
        @go = {
          take(&bump!)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects a silent function', () => {
      expect(() => compileSource(`
        x *Integer = 0
        fire. = { x <- 1 }
        run = (f () -> ()) -> { f() }
        @go = {
          run(&fire.)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects a `=>` param passed on', () => {
      expect(() => compileSource(`
        run = (f () -> ()) -> { f() }
        @go! = (g () => ()) -> {
          run(&g)
          g()
        }
      `)).toThrow(rejected);
    });

    it('rejects one on a class method', () => {
      expect(() => compileSource(`
        x *Integer = 0
        bump! = { x <- 1 }
        C = () -> *{
          @run = (f () -> ()) -> { return 1 }
        }
        @go! = {
          c = C()
          n Integer = c.run(&bump!)
          return n
        }
      `)).toThrow(rejected);
    });

    it('rejects one on a named param', () => {
      expect(() => compileSource(`
        x *Integer = 0
        bump! = { x <- 1 }
        run = (f: () -> ()) -> { f() }
        @go = {
          run(f: &bump!)
          return 1
        }
      `)).toThrow(rejected);
    });

    it('rejects one in a return', () => {
      expect(() => compileSource(`
        x *Integer = 0
        bump! = { x <- 1 }
        run = (f () -> ()) -> {
          f()
          return 1
        }
        @go = { return run(&bump!) }
      `)).toThrow(rejected);
    });

    it('rejects one in a doc param', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ run (f: () -> ()) -> (n: Integer) }
        x *Integer = 0
        bump! = { x <- 1 }
        @go! = {
          s = Svc()
          :n Integer = s.run(f: &bump!)
          return :n
        }
      `)).toThrow(rejected);
    });

    it('accepts a read-only function', () => {
      expect(() => compileSource(`
        get = { return 1 }
        run = (f () -> ()) -> {
          f()
          return 1
        }
        @go = { return run(&get) }
      `)).not.toThrow();
    });

    it('accepts an untracked function', () => {
      expect(() => compileSource(`
        untracked n *Integer = 0
        untracked note! = { n <- 1 }
        run = (f () -> ()) -> {
          f()
          return 1
        }
        @go = { return run(&note!) }
      `)).not.toThrow();
    });
  });

  it('a `!` function declared in a body can\'t be passed by reference yet', () => {
    expect(() => compileSource(`
      run! = (f () => ()) -> { f() }
      @go! = {
        m *Integer = 0
        f! = { m <- 1 }
        run!(&f!)
        return m
      }
    `)).toThrow(/'&f!' — a '!' function declared in a body can't be passed by reference yet/);
  });
});

describe('a function named like a builtin', () => {
  it('shadows it, before and after its declaration', () => {
    expect(() => compileSource(`
      @a = { return first(1) }
      first = (i Integer) -> { return i + 1 }
      @b = { return first(2) }
    `)).not.toThrow();
  });

  it('leaves the method form alone', () => {
    expect(() => compileSource(`
      first = (i Integer) -> { return i + 1 }
      @a = { return Text.first("abc") }
    `)).not.toThrow();
  });

  it('the builtin reports a wrong argument count', () => {
    expect(() => compileSource(`
      @go = { return Text.take("abc") }
    `)).toThrow(/'take' takes 2 arguments, got 1/);
    expect(() => compileSource(`
      @go = { return Text.slice("abc") }
    `)).toThrow(/'slice' takes 2 to 3 arguments, got 1/);
    expect(() => compileSource(`
      @go = {
        x Text = Text.take("abc")
        return x
      }
    `)).toThrow(/'take' takes 2 arguments, got 1/);
  });
});

describe('effect arrows in signatures', () => {
  const useWidget = `
    use Widget
    @go. = { x Integer = 1 }
  `;
  const self = ':*';

  it.each([
    ['a read', { total: [{ re: ['Integer'], writes: false }] }],
    ['the identity', { me: [{ re: [self], writes: false }] }],
    ['no claim', { total: [{ re: ['Integer'] }] }],
    ['a write', { pop: [{ re: ['Integer'], writes: true }] }],
    ['a write replying self', { sort: [{ args: ['Integer'], re: [self], writes: true }] }],
    ['no reply', { log: [{ args: ['Text'], writes: true }] }],
    ['no reply, a silent name', { 'log.': [{ args: ['Text'], writes: true }] }],
  ])('%s is valid', (_, entry) => {
    expect(() => compileSource(useWidget, { remotes: [{ path: 'Widget', service: { public: entry } }] })).not.toThrow();
  });

  it.each([
    ['a read', { 'log.': [{ args: ['Text'], writes: false }] }],
    ['no claim', { 'log.': [{ args: ['Text'] }] }],
  ])('no reply and %s is an error', (_, entry) => {
    expect(() => compileSource(useWidget, { remotes: [{ path: 'Widget', service: { public: entry } }] })).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) -> self` is valid', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) -> self) -> result: 1
    `)).not.toThrow();
  });

  it('function type `(Integer) => self` is valid', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) => self) -> result: 1
    `)).not.toThrow();
  });

  it('function type `(Integer) => (Integer)` is valid', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) => (Integer)) -> result: 1
    `)).not.toThrow();
  });

  it('function type `(Integer) ~> (Integer)` is valid', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) ~> (Integer)) -> result: 1
    `)).not.toThrow();
  });

  it('function type `(Integer) => .` is valid', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) => .) -> result: 1
    `)).not.toThrow();
  });

  it('function type `(Integer) -> .` is an error', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) -> .) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) ~> .` is an error', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) ~> .) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) ~> self` is an error', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) ~> self) -> result: 1
    `)).toThrow(/has nothing to read/);
  });

  it('function type `(Integer) -> (self)` is an error', () => {
    expect(() => compileSource(`
      @a = (cb: (Integer) -> (self)) -> result: 1
    `)).toThrow(/./);
  });

  it('`untracked` prefixes a doc entry', () => {
    const p = parseInterface(`{
      untracked log *Text
      untracked write. (Text) => .
      untracked set label (Text)
      total () -> (Integer)
    }`);
    expect(p.__untracked).toEqual(['log', 'write.', 'label']);
    expect(p['write.'][0].effect).toBe('write');
  });

  it('`untracked` is reserved for locals', () => {
    expect(() => compileSource(`
      @go = {
        untracked Integer = 1
        return untracked
      }
    `)).toThrow();
    expect(() => compileSource(`
      @go = (untracked Integer) -> { return 1 }
    `)).toThrow();
  });

  it('a local bound by a bare named param `untracked:` can\'t be read', () => {
    expect(() => compileSource(`
      @go = (untracked: Integer) -> { return untracked }
    `)).toThrow();
  });

  it('a function may be named `@untracked` or `#untracked`', () => {
    expect(() => compileSource(`
      @untracked = { return 1 }
    `)).not.toThrow();
    expect(() => compileSource(`
      #untracked = { return 1 }
      @go = { return 1 }
    `)).not.toThrow();
  });

  it('a doc entry `untracked (…)` is a function with that name', () => {
    const p = parseInterface('{ untracked () -> (Integer) }');
    expect(p.untracked[0].effect).toBe('read');
    expect(p.__untracked).toBeUndefined();
  });

  it('a member named `untracked` can be called', () => {
    expect(() => compileSource(`
      use Svc
      @go = {
        :n Integer = Svc.untracked()
        return :n
      }
    `,
      { remotes: [{ path: 'Svc', service: { public: { untracked: [{ re: [{ n: 'Integer' }], writes: false }] } } }] })).not.toThrow();
  });

  it('an effect arrow is only for signatures', () => {
    expect(() => compileSource(`
      @a = (i Integer) => i
    `)).toThrow(/only for signatures/);
    expect(() => compileSource(`
      @a = (i Integer) ~> i
    `)).toThrow(/only for signatures/);
  });

  it('a generated doc states each function\'s effect', () => {
    const { interface: doc } = compileSource(`
      a *Integer = 0
      @inc! = (i Integer) -> { a <- a + i }
      @take! = {
        v Integer = a
        a <- 0
        return v
      }
      @ping. = { a <- 1 }
      @me = { self }
      @total = { return a }
    `);
    expect(opIn(doc.service, 'inc!')).toEqual([{ args: ['Integer'], re: [':*'], writes: true }]);
    expect(opIn(doc.service, 'take!')).toEqual([{ re: ['Integer'], writes: true }]);
    expect(opIn(doc.service, 'ping.')).toEqual([{ writes: true }]);
    expect(opIn(doc.service, 'me')).toEqual([{ re: [':*'], writes: false }]);
    expect(opIn(doc.service, 'total')[0].writes).toBe(false);
  });

  it('a claim spreads: a function reading a `~>` gets `~>` in its own doc', () => {
    const { interface: doc } = compileSource(`
      use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
      s = Svc()
      helper = {
        :n Integer = s.guess()
        return :n
      }
      @direct = {
        :n Integer = s.guess()
        return :n
      }
      @indirect = {
        :n Integer = helper()
        return :n
      }
      @plain = { return 1 }
    `);
    expect(opIn(doc.service, 'direct')[0]).not.toHaveProperty('writes');
    expect(opIn(doc.service, 'indirect')[0]).not.toHaveProperty('writes');
    expect(opIn(doc.service, 'plain')[0].writes).toBe(false);
  });

  it('a foreign silent function needs no dot in its name', () => {
    const { output } = compileSource(`
      use Logger
      @go. = { Logger.log("x")... }
    `,
      { remotes: [{ path: 'Logger', service: { public: { log: [{ args: ['Text'], writes: true }] } } }] });
    expect(output).toBeTruthy();
  });

  it('`...` still needs a silent function', () => {
    expect(() => compileSource(`
      use Logger
      @go. = { Logger.get("x")... }
    `,
      { remotes: [{ path: 'Logger', service: { public: { get: [{ args: ['Text'], re: ['Integer'], writes: false }] } } }] })).toThrow(/needs a silent/);
  });
});

describe('effect enforcement', () => {
  it('a function that writes must say so', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @go = { a <- 1
       return 1 }
    `)).toThrow(/'@go' writes \(a <- …\), so it must be named '@go!' or '@go\.'/);
  });

  it('a local cell doesn\'t count', () => {
    expect(() => compileSource(`
      @go = {
        a *Integer = 0
        a <- 1
        return a
      }
    `)).not.toThrow();
  });

  it('a param cell does', () => {
    expect(() => compileSource(`
      @go = (x *Integer) -> { x <- 1
       return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('the effect spreads through calls', () => {
    expect(() => compileSource(`
      a *Integer = 0
      bump! = { a <- 1 }
      @go = { bump!()
       return 1 }
    `)).toThrow(/'@go' writes \(bump!\(…\)\)/);
  });

  it('a silent call counts', () => {
    expect(() => compileSource(`
      a *Integer = 0
      fire. = { a <- 1 }
      @go = { fire...
       return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('a named local function answers for its name', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @go! = {
        f = (i Integer) -> { a <- i }
        f(1)
      }
    `)).toThrow(/'f' writes/);
  });

  it('an anonymous function\'s writes belong to the function defining it', () => {
    expect(() => compileSource(`
      a *Integer = 0
      @go = { x = over([1]) |v| { a <- v }
       return 1 }
    `)).toThrow();
  });

  it('a public parent is found: overriding its `!` needs no write', () => {
    expect(() => compileSource(`
      @P = () -> *{
        n *Integer = 0
        @g! = { n <- 1 }
      }
      @U = @P ^ *{ @g! = { return self } }
    `)).not.toThrow();
  });

  it('a public class is found: writing a fresh actor of it is no write', () => {
    expect(() => compileSource(`
      @C = () -> *{
        n *Integer = 0
        @g! = { n <- 1 }
      }
      @go = {
        c = @C()
        c.g!()
        return 1
      }
    `)).not.toThrow();
  });

  describe('discarded reads on typed receivers', () => {
    it('a typed param', () => {
      expect(() => compileSource(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (c C) -> {
          c.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a write-capability param', () => {
      expect(() => compileSource(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (c *C) -> {
          c.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a class param', () => {
      expect(() => compileSource(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        D = (c C) -> *{
          @go = {
            c.g()
            return 1
          }
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a member inherited by the param\'s class', () => {
      expect(() => compileSource(`
        C = () -> *{
          @g = { return 1 }
          @quiet = { b Integer = 1 }
        }
        U = C ^ *{}

        @go = (u U) -> {
          u.g()
          return 1
        }
      `)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('nothing to lose: a function with no value', () => {
      expect(() => compileSource(`
        C = () -> *{
          @g = { return 1 }
          @quiet = () -> ()
        }
        U = C ^ *{}

        @go = (c C) -> {
          c.quiet()
          return 1
        }
      `)).not.toThrow();
    });
  });

  it('a `!` function that never writes is an error', () => {
    expect(() => compileSource(`
      @go! = { return 1 }
    `)).toThrow(/'@go!' never writes/);
  });

  it('an override may be purer than the function it overrides', () => {
    expect(() => compileSource(`
      Base = () -> *{
        a *Integer = 0
        @go! = { a <- 1 }
      }
      Sub = Base ^ *{
        @go! = { return 1 }
      }
      @t = { return 1 }
    `)).not.toThrow();
  });

  it('discarding a read is an error', () => {
    expect(() => compileSource(`
      get = { return 1 }
      @go = {
        get()
        return 2
      }
    `)).toThrow(/The value of 'get\(\)' is discarded/);
  });

  it('writes to an actor created here don\'t count', () => {
    expect(() => compileSource(`
      C = () -> *{
        a *Integer = 0
        @inc! = { a <- 1 }
      }
      @make = {
        c = C()
        c.inc!().inc!()
        return c
      }
    `)).not.toThrow();
  });

  it('passing it on first makes a later write count', () => {
    expect(() => compileSource(`
      C = () -> *{
        a *Integer = 0
        @inc! = { a <- 1 }
      }
      keep = (c C) -> { return 1 }
      @make = {
        c = C()
        n Integer = keep(c)
        c.inc!()
        return n
      }
    `)).toThrow(/'@make' writes/);
  });

  it('a held actor\'s write counts', () => {
    expect(() => compileSource(`
           C = () -> *{
             a *Integer = 0
             @inc! = { a <- 1 }
           }
           c = C()
           @go = { c.inc!()
      return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('a foreign writer counts, by its arrow', () => {
    expect(() => compileSource(`
      use Svc
      @go = { Svc.sort(1)
       return 1 }
    `, { remotes: [{ path: 'Svc', service: { public: { sort: [{ args: ['Integer'], re: [':*'], writes: true }] } } }] })).toThrow(/'@go' writes/);
  });

  it('a foreign read doesn\'t count, even with a bang in its name', () => {
    expect(() => compileSource(`
      use Svc
      @go = {
        :n Integer = Svc.uniq!()
        return :n
      }
    `, { remotes: [{ path: 'Svc', service: { public: { 'uniq!': [{ re: [{ n: 'Integer' }], writes: false }] } } }] })).not.toThrow();
  });

  it('a purported read counts as a read', () => {
    expect(() => compileSource(`
      use Svc
      @go = {
        :n Integer = Svc.get()
        return :n
      }
    `, { remotes: [{ path: 'Svc', service: { public: { get: [{ re: [{ n: 'Integer' }] }] } } }] })).not.toThrow();
  });

  describe('calling a `~>`', () => {
    it('a `!` function may rest on it alone', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()
        @a! = {
          :n Integer = s.guess()
          x Integer = n
        }
      `)).not.toThrow();
    });

    it('a `!` function may rest on an own function that calls it', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()
        helper = {
          :n Integer = s.guess()
          return :n
        }
        @a! = {
          :n Integer = helper()
          x Integer = n
        }
      `)).not.toThrow();
    });

    it('a silent function may rest on it alone', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()
        @a. = {
          :n Integer = s.guess()
          x Integer = n
        }
      `)).not.toThrow();
    });

    it('a claim crosses classes and locals, until nothing changes', () => {
      const { interface: doc } = compileSource(`
        use Svc = "./svc" as () -> *{
          guess () ~> (n: Integer)
          sure () -> (n: Integer)
        }
        @C = () -> *{
          s = Svc()
          @g = {
            :n Integer = s.guess()
            return :n
          }
          @h = {
            :n Integer = s.sure()
            return :n
          }
        }
        D = () -> *{
          c = @C()
          @viaField = {
            :n Integer = c.g()
            return :n
          }
        }
        @viaLocal = {
          c = @C()
          :n Integer = c.g()
          return :n
        }
        @viaFresh = {
          :n Integer = @C().g()
          return :n
        }
        @viaTwoClasses = {
          d = D()
          :n Integer = d.viaField()
          return :n
        }
        @viaParam = (c @C) -> {
          :n Integer = c.g()
          return :n
        }
        @direct = {
          s = Svc()
          :n Integer = s.guess()
          return :n
        }
        @certain = {
          c = @C()
          :n Integer = c.h()
          return :n
        }
      `);
      for (const name of ['g', 'viaLocal', 'viaFresh', 'viaTwoClasses', 'viaParam', 'direct']) {
        expect(opIn(doc.service, name)[0]).not.toHaveProperty('writes');
      }
      expect(opIn(doc.service, 'h')[0].writes).toBe(false);
      expect(opIn(doc.service, 'certain')[0].writes).toBe(false);
    });

    it('a claim shows on a public class\'s members', () => {
      const { interface: doc } = compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()

                @Pub = () -> *{
                  t = Svc()
                  @g = {
                    :n Integer = t.guess()
                    return :n
                  }
                }
      `);
      expect(opIn(doc.service, 'g')[0]).not.toHaveProperty('writes');
    });

    it('a claim through a class is reason enough for `!`', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()

                C = () -> *{
                  t = Svc()
                  @g = {
                    :n Integer = t.guess()
                    return :n
                  }
                }
                c = C()
                @a! = {
                  :n Integer = c.g()
                  x Integer = n
                }
      `)).not.toThrow();
    });

    it('functions calling each other settle', () => {
      const { interface: doc } = compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()

                p = (i Integer) -> {
                  if i == 0 {
                    :n Integer = s.guess()
                    return n
                  }
                  return q(i)
                }
                q = (i Integer) -> { return p(i - 1) }
                @go = {
                  v Integer = q(1)
                  return v
                }
      `);
      expect(opIn(doc.service, 'go')[0]).not.toHaveProperty('writes');
    });

    it('`!` and `.` keep `=>` in their docs', () => {
      const { interface: doc } = compileSource(`
        use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
        s = Svc()
        @a! = {
          :n Integer = s.guess()
          x Integer = n
        }
        @b. = {
          :n Integer = s.guess()
          x Integer = n
        }
      `);
      expect(opIn(doc.service, 'a!')).toEqual([{ re: [':*'], writes: true }]);
      expect(opIn(doc.service, 'b.')).toEqual([{ writes: true }]);
    });
  });

  it('a `->` param rejects a writing function', () => {
    expect(() => compileSource(`
           a *Integer = 0
           run = (f (Integer) -> (Integer)) -> { return f(1) }
           @go! = {
             n Integer = run((i Integer) -> { a <- i
      return i })
             return n
           }
    `)).toThrow(/takes a read-only function/);
  });

  describe('`->` slots', () => {
    it('rejects a writing function in a type field', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          r = R(f: () -> { a <- 1 }, g!: () -> { a <- 2 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a class method', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          n Integer = c.take(() -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a class param', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          x = C(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in an inherited class param', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          x = D(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a named doc param', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ take (f: () -> ()) -> (n: Integer)
         pos (() -> ()) -> (n: Integer)
         give (f: () => ()) => self }
        a *Integer = 0
        @go! = {
          a <- 0
          s = Svc()
          :n Integer = s.take(f: () -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('rejects a writing function in a positional doc param', () => {
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ take (f: () -> ()) -> (n: Integer)
         pos (() -> ()) -> (n: Integer)
         give (f: () => ()) => self }
        a *Integer = 0
        @go! = {
          a <- 0
          s = Svc()
          :n Integer = s.pos(() -> { a <- 1 })
        }
      `)).toThrow(/takes a read-only function/);
    });

    it('accepts a writing function in a `=>` slot', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          r = R(f: () -> { b Integer = 1 }, g!: () -> { a <- 1 })
        }
      `)).not.toThrow();
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          c.give!(() -> { a <- 1 })
        }
      `)).not.toThrow();
      expect(() => compileSource(`
        use Svc = "./svc" as () -> *{ take (f: () -> ()) -> (n: Integer)
         pos (() -> ()) -> (n: Integer)
         give (f: () => ()) => self }
        a *Integer = 0
        @go! = {
          a <- 0
          s = Svc()
          s.give(f: () -> { a <- 1 })
        }
      `)).not.toThrow();
    });

    it('accepts a reading function in a `->` slot', () => {
      expect(() => compileSource(`
        term R(f: () -> (), g!: () => ())
        a *Integer = 0
        C = (f: () -> ()) -> *{
          @take = (f () -> ()) -> { return 1 }
          @give! = (f () => ()) -> { f() }
        }
        D = C ^ *{}

        @go! = (c C) -> {
          a <- 0
          n Integer = c.take(() -> { b Integer = 1 })
        }
      `)).not.toThrow();
    });

    it('reads the slot\'s own arrow, not one inside its params', () => {
      expect(() => compileSource(`
        a *Integer = 0
        run! = (f (g: () -> ()) => ()) -> { a <- 1 }
        @go! = { run!((g:) -> { a <- 1 }) }
      `)).not.toThrow();
    });
  });

  describe('`!` functions declared in a body', () => {
    it('a tail value is an error', () => {
      expect(() => compileSource(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = {
            n <- 1
            n
          }
          f!()
        }
      `)).toThrow("'f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
    });

    it('a value on one path and a fall-through on another is an error', () => {
      expect(() => compileSource(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = (b Boolean) -> {
            n <- 1
            if b { return 1 }
          }
          f!(true)
        }
      `)).toThrow(/'f!' returns a value on one path/);
    });

    it('never writing is an error', () => {
      expect(() => compileSource(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = { return 1 }
          v Integer = f!()
        }
      `)).toThrow(/'f!' never writes/);
    });

    it('writing through a `=>` param, a sibling, or a held actor is a write', () => {
      expect(() => compileSource(`
        n *Integer = 0
        @go! = {
          n <- 0
          f! = (g () => ()) -> { g() }
        }
      `)).not.toThrow();
      expect(() => compileSource(`
        @go = {
          m *Integer = 0
          f! = { m <- 1 }
          h! = { f!() }
          h!()
          return m
        }
      `)).not.toThrow();
      expect(() => compileSource(`
        C = () -> *{
          k *Integer = 0
          @g! = { k <- 1 }
        }
        @go = {
          c = C()
          f! = { c.g!() }
          f!()
          return 1
        }
      `)).not.toThrow();
    });

    it('a write to the enclosing function\'s own cell needs `!` on the name, but not on the enclosing function', () => {
      expect(() => compileSource(`
        @go = {
          m *Integer = 0
          f! = { m <- 1 }
          f!()
          return m
        }
      `)).not.toThrow();
      expect(() => compileSource(`
        @go = {
          m *Integer = 0
          f = { m <- 1 }
          f()
          return m
        }
      `)).toThrow(/'f' writes/);
    });

    it('a write past the enclosing function makes it a writer too', () => {
      expect(() => compileSource(`
        n *Integer = 0
        @go = {
          f! = { n <- 1 }
          f!()
          return 1
        }
      `)).toThrow(/'@go' writes/);
    });
  });

  it('a `=>` param accepts one, and calling it counts as a write', () => {
    expect(() => compileSource(`
           a *Integer = 0
           run! = (f (Integer) => (Integer)) -> { return f(1) }
           @go! = {
             n Integer = run!((i Integer) -> { a <- i
      return i })
             return n
           }
    `)).not.toThrow();
    expect(() => compileSource(`
      run = (f (Integer) => (Integer)) -> { return f(1) }
      @go = { return 1 }
    `)).toThrow(/'run' writes/);
  });

  it('a class that writes while constructing must be `!`', () => {
    expect(() => compileSource(`
      use Svc
      W = () -> *{
        Svc.ping!()
        @get = { return 1 }
      }
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { public: { 'ping!': [{ re: [':*'], writes: true }] } } }] })).toThrow(/Class 'W' writes/);
  });

  it('a file constructor\'s alias and arrow must agree', () => {
    expect(() => compileSource(`
      use Widget = "./w" as (a: Integer) => *{ get () -> (n: Integer) }
      @go = { return 1 }
    `)).toThrow(/alias must be 'Widget!'/);
    expect(() => compileSource(`
      use Widget! = "./w" as (a: Integer) -> *{ get () -> (n: Integer) }
      @go = { return 1 }
    `)).toThrow(/can't carry '!'/);
  });
});

describe('a fresh actor writes only itself — validation', () => {
  it('a call that writes only the fresh actor isn\'t a write', () => {
    expect(() => compileSource(`
            use Svc = "./svc" as {
              ping! () => self
              Thing () -> *{ poke! () => self }
            }
            W = () -> *{
              n *Integer = 0
              @hit! = { n <- 1 }
            }
          @go = {
        w = W()
        w.hit!()
        return 1
      }
    `)).not.toThrow();
  });

  it('a call that writes past the fresh actor is', () => {
    expect(() => compileSource(`
            use Svc = "./svc" as {
              ping! () => self
              Thing () -> *{ poke! () => self }
            }
            W = () -> *{
              n *Integer = 0
              @hit! = { Svc.ping!() }
            }
          @go = {
        w = W()
        w.hit!()
        return 1
      }
    `)).toThrow(/'@go' writes \(w\.hit!\(…\)\)/);
  });

  it('through its own function, too', () => {
    const src = `
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      W = () -> *{
        @hit! = { @out!() }
        @out! = { Svc.ping!() }
      }
      @go = {
        w = W()
        w.hit!()
        return 1
      }
    `;
    expect(() => compileSource(src)).toThrow(/'@go' writes/);
  });

  it('a fresh actor of a dependency\'s class always counts', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      @go = {
        t = Svc.Thing()
        t.poke!()
        return 1
      }
    `)).toThrow(/'@go' writes/);
  });

  it('a constructor calling its own function that writes only itself doesn\'t write', () => {
    expect(() => compileSource(`
            use Svc = "./svc" as {
              ping! () => self
              Thing () -> *{ poke! () => self }
            }
            W = () -> *{
              n *Integer = 0
              @hit! = { n <- 1 }
            }
          V = W ^ *{
        @hit!()
      }
      @go = { return 1 }
    `)).not.toThrow();
  });

  it('a constructor calling its own function that writes past it does', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        ping! () => self
        Thing () -> *{ poke! () => self }
      }
      W = () -> *{
        @hit! = { Svc.ping!() }
        @hit!()
      }
      @go = { return 1 }
    `)).toThrow(/Class 'W' writes \(@hit!\(…\)\) while constructing/);
  });
});

describe('an anonymous function in a `=>` slot — validation', () => {
  it('has no tail return', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => (Integer)) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          2
        })
      }
    `)).toThrow(/has no tail return.*Did you mean 'return'/);
  });

  it('gives a value with `return`', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => (Integer)) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          return 2
        })
      }
    `)).not.toThrow();
  });

  it('falling off the end returns self, which a value slot refuses', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => (Integer)) -> { a <- 0 }
      @go! = {
        run!(() -> { a <- 1 })
      }
    `)).toThrow(/returns a value here.*falls off the end, which returns self/);
  });

  it('a `=> self` slot takes falling off the end, and a tail write', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => self) -> { a <- 0 }
      @go! = {
        run!(() -> { a <- 1 })
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => self) -> { a <- 0 }
      @go! = {
        run!(() -> a <- 1)
      }
    `)).not.toThrow();
  });

  it('a `=> self` slot refuses a value', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => self) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          return 2
        })
      }
    `)).toThrow(/returns self here.*returns a value/);
  });

  it('a `=> .` slot refuses a value', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f () => .) -> { a <- 0 }
      @go! = {
        run!(() -> {
          a <- 1
          return 2
        })
      }
    `)).toThrow(/takes a silent function here/);
  });

  it('a `->` slot keeps its tail return', () => {
    expect(() => compileSource(`
      run = (f () -> (Integer)) -> { return f() }
      @go = {
        n Integer = run(() -> { return 2 })
        return n
      }
    `)).not.toThrow();
  });
});

describe('untracked', () => {
  it('a write to an untracked cell doesn\'t count', () => {
    expect(() => compileSource(`
      untracked hits *Integer = 0
      @go = { hits <- 1
       return 1 }
    `)).not.toThrow();
  });

  it('a write to an untracked published cell doesn\'t count, from its own actor', () => {
    expect(() => compileSource(`
      untracked @log *Text = ""
      @get = {
        @log <- @log + "x"
        return 1
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      untracked @log *Text = ""
      untracked @write. = (m Text) -> { @log <- @log + m }
      @get = {
        @write("x")...
        return 1
      }
    `)).not.toThrow();
  });

  it('a call to an untracked function doesn\'t count', () => {
    expect(() => compileSource(`
      untracked log *Integer = 0
      untracked write. = (m Integer) -> { log <- m }
      @go = { write(1)...
       return 1 }
    `)).not.toThrow();
  });

  it('a call to an untracked nested actor doesn\'t count', () => {
    expect(() => compileSource(`
           Logger = () -> *{
             n *Integer = 0
             @add! = { n <- 1 }
           }
           untracked audit = Logger()
           @go = { audit.add!()
      return 1 }
    `)).not.toThrow();
  });

  it('an untracked function can only write untracked state', () => {
    expect(() => compileSource(`
      a *Integer = 0
      untracked @write. = { a <- 1 }
    `)).toThrow(/is untracked, so it can only write untracked state/);
  });

  it('an untracked member in a foreign doc doesn\'t count', () => {
    expect(() => compileSource(`
      use Svc
      @go = { Svc.write(1)...
       return 1 }
    `,
      { remotes: [{ path: 'Svc', service: { public: { 'write.': [{ args: ['Integer'], writes: 'untracked' }] } } }] })).not.toThrow();
  });

  it('crosses actor borders in the generated doc', () => {
    const { interface: doc } = compileSource(`
      untracked @log *Text = ""
      untracked hidden *Text = ""
      untracked @write. = (m Text) -> { hidden <- m }
    `);
    expect(doc.service[':log'].public.$set).toEqual([{ args: ['Text'], writes: 'untracked' }]);
    expect(opIn(doc.service, 'write.')).toEqual([{ args: ['Text'], writes: 'untracked' }]);
  });

  it('is an error before anything but a declaration', () => {
    expect(() => compileSource(`
      untracked 1
    `)).toThrow(/must come before a declaration/);
  });
});
// A class named with `!` writes while constructing: here it tells `Svc`. Also the
// script of the public-class describe.
const chained = String.raw`
    use Svc = "./svc" as {
      note. () => .
    }

    term Item(name: Text)

    C = () -> *{
      acc *Integer = 0
      @inc! = (i Integer) -> { acc <- acc + i }
      @branch! = (c Boolean) -> {
        if c {
          acc <- 1
          return self
        }
        return self
      }
      @pop! = {
        acc <- acc + 1
        return Item(name: "x")
      }
      @total = { return acc }
      @twice! = (i Integer) -> {
        @inc!(i)
        @inc!(i)
      }
      @chainTwice! = (i Integer) -> { @inc!(i).inc!(i) }
      @chainTotal! = (i Integer) -> { return @inc!(i).total() }
    }

    W! = () -> *{
      a *Integer = 0
      Svc.note...
      @add! = (i Integer) -> { a <- a + i }
      @get = { return a }
    }

    @onHeld = {
      c = C()
      v Integer = c.inc!(5).inc!(2).total()
      return v
    }

    @onFresh = {
      v Integer = C().inc!(5).inc!(2).total
      return v
    }

    @bindsReceiver = {
      c = C()
      d = c.inc!(5)
      d.inc!(2)
      v Integer = c.total()
      return v
    }

    @branchInChild = {
      v Integer = C().branch!(true).total()
      return v
    }

    @boundValue = {
      i Item = C().pop!()
      n Text = i.name
      return n
    }

    @bangClass! = {
      v Integer = W!().add!(2).get()
      return v
    }

    @bangClassAnnotated! = {
      w W = W!()
      w.add!(3)
      v Integer = w.get()
      return v
    }

    Base! = () -> *{
      Svc.note...
      @one = { return 1 }
    }

    S! = Base! ^ *{
      @more = { return 10 }
    }

    @bangSuper! = {
      s = S!()
      a Integer = s.one()
      b Integer = s.more()
      return a + b
    }

    @selfCallInChild = {
      v Integer = C().twice!(2).total()
      return v
    }

    @selfChainInChild = {
      v Integer = C().chainTwice!(3).total()
      return v
    }

    @selfChainValueInChild = {
      c = C()
      v Integer = c.chainTotal!(4)
      return v
    }

    P = () -> *{
      @one = { return 1 }
    }

    D = P ^ *{
      @two = {
        v Integer = @one()
        return v + 1
      }
    }

    @selfCallInherited = {
      d = D()
      v Integer = d.two()
      return v
    }

    @childrenApart = {
      a = C()
      b = C()
      a.twice!(1)
      b.twice!(5)
      x Integer = a.total()
      y Integer = b.total()
      return x, y
    }

    \ A public class named with !
    @Pub! = () -> *{
      Svc.note...
      @one = { return 5 }
    }

    @pubBang! = {
      p = @Pub!()
      n Integer = p.one()
      return n
    }
`;

describe('chained calls', () => {
  const script = chained;

  it('chains on a child held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onHeld', fr: 'c' } },
      { output: { id: '1', re: 7, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('chains on a fresh construction', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onFresh', fr: 'c' } },
      { output: { id: '1', re: 7, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a bang call binds the receiver', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bindsReceiver', fr: 'c' } },
      { output: { id: '1', re: 7, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a write in a returning branch takes effect in a child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'branchInChild', fr: 'c' } },
      { output: { id: '1', re: 1, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a value-returning `!` call yields its value once bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boundValue', fr: 'c' } },
      { output: { id: '1', re: 'x', 'ty': 'Text', to: 'c' } },
    );
  });

  it('an actor of a class named with `!` is annotated without the `!`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangClassAnnotated!', fr: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a subclass inherits from a class named with `!`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangSuper!', fr: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: 11, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('a class named with `!` is constructed and chains on the new actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangClass!', fr: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: 2, 'ty': 'Integer', to: 'c' } },
    );
  });

  it.each([
    ['selfCallInChild', 4],
    ['selfChainInChild', 6],
    ['selfChainValueInChild', 4],
    ['selfCallInherited', 2],
  ])('self-calls in a child: %s', async (op, expected) => {
    await expectBehavior(script,
      { input: { id: '1', op, fr: 'c' } },
      { output: { id: '1', re: expected, 'ty': 'Integer', to: 'c' } },
    );
  });

  it('self-calls stay on their own child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'childrenApart', fr: 'c' } },
      { output: { id: '1', re: [2, 10], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });
});

describe('chained calls through a remote', () => {
  const source = `
    use Thing = "./thing" as (a: Integer) -> *{
      inc! (Integer) => self
      total () -> (value: Integer)
    }
    t = Thing(a: 5)
    @go! = {
      :value Integer = t.inc!(2).total()
      return :value
    }
  `;

  it('the next call goes to the address in `ty`', async () => {
    const actor = await createActor(source, {
      expects: [{ output: expect.objectContaining({ op: { $new: { a: 5 } }, to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<./thing:1>', 'ty': './thing', fr: './thing' } },
      { input: { id: '99', op: 'go!', fr: 'caller' } },
      { output: expect.objectContaining({ op: { 'inc!': 2 }, to: './thing:1' }) },
      { input: { id: '2', re: '#<./thing:9>', 'ty': './thing' } },
      { output: expect.objectContaining({ op: 'total', to: './thing:9' }) },
      { input: { id: '3', re: { value: 7 }, ty: { value: 'Integer' } } },
      { output: expect.objectContaining({ id: '99', re: { value: 7 }, to: 'caller' }) },
    );
  });
});

describe('a public class named with `!`', () => {
  it('is constructed by that name in its own file', async () => {
    await expectBehavior(chained,
      { input: { id: '1', op: 'pubBang!', fr: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: 5, 'ty': 'Integer', to: 'c' } },
    );
  });
});

describe('a type field\'s name matches its arrow — validation', () => {
  it('a writing field must be named with `!`', () => {
    expect(() => compileSource(`
      term T(run: () => (Integer))
      @go = { return 1 }
    `)).toThrow(/Field 'run' holds a writing function \('=>'\), so it must be named 'run!'/);
  });

  it('a read-only field takes no `!`', () => {
    expect(() => compileSource(`
      term T(run!: () -> (Integer))
      @go = { return 1 }
    `)).toThrow(/takes no '!' — name it 'run'/);
    expect(() => compileSource(`
      term T(run!: () ~> (Integer))
      @go = { return 1 }
    `)).toThrow(/takes no '!'/);
  });

  it('a value field takes no `!`', () => {
    expect(() => compileSource(`
      term T(n!: Integer)
      @go = { return 1 }
    `)).toThrow(/Field 'n!' is a value/);
  });

  it('a silent field is named with `.` alone', () => {
    expect(() => compileSource(`
      term T(run!: () => .)
      @go = { return 1 }
    `)).toThrow(/name it 'run\.', without '!'/);
  });

  it('reads the field\'s own arrow, not one inside its params', () => {
    expect(() => compileSource(`
      term T(run: (f: () => ()) -> (Integer))
      @go = { return 1 }
    `)).not.toThrow();
  });

  it('a writing field is called by its whole name', () => {
    expect(() => compileSource(`
      term T(run!: () => (Integer))
      @go! = (t T) -> { return t.run() }
    `)).toThrow(/Field 'run!' on 'T' writes — call it '.run!\(…\)'/);
  });

  it('calling a writing field is a write', () => {
    expect(() => compileSource(`
      term T(run!: () => (Integer))
      @go = (t T) -> { return t.run!() }
    `)).toThrow(/'@go' writes \(t\.run!\(…\)\)/);
    expect(() => compileSource(`
      term T(run!: () => (Integer))
      @go! = (t T) -> { return t.run!() }
    `)).not.toThrow();
  });
});