import { expectBehavior, compileSource, createActor, expectActorBehavior } from '../helpers.js';
import { parseInterface } from '../../src/parser_interface.js';

// An op's signatures in a service document, at whichever address has it.
const opIn = (node, name) => node?.public?.[name]
  ?? Object.entries(node || {}).filter(([k]) => k.startsWith(':') || k === 'instance').map(([, n]) => opIn(n, name)).find(Boolean);

// ═══════════════════════════════════════════════════════════════════════════════
// A `!` function writes. Its return paths say what it yields: falling off the end
// returns self, `return v` returns v, and there is no tail return. A self-return
// is `{ re: ['#<:>'] }`, with the parent promoting the address.
// Design: notes/mutation-suffix-2026-10-31.md.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation and validation ───────────────────────────────────────────────

// A `!` function with no type in its header returns self: a final value would be discarded.
describe('! function — tail errors', () => {
  const body = (b) => `acc *Integer = 0\n@m! = (i Integer) { ${b} }\n`;
  const discarded = "'@m!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it";

  it('a tail name is an error pointing at the type', () => {
    expect(() => compileSource(body('acc <- i\n i'))).toThrow(discarded);
  });

  it('a tail operator expression is an error', () => {
    expect(() => compileSource(body('acc <- i\n i + 1'))).toThrow(discarded);
  });

  it('a tail literal is an error', () => {
    expect(() => compileSource(body('acc <- i\n 1'))).toThrow(discarded);
  });

  it('a bare tail `self` is an error naming the fix', () => {
    expect(() => compileSource(body('acc <- i\n self'))).toThrow(/write 'return self'/);
  });

  it('a value in an arrow body is a tail value', () => {
    expect(() => compileSource('@m! = () -> 1\n')).toThrow(discarded);
  });

  it('a tail value in an else branch is an error', () => {
    expect(() => compileSource(body('if i == 0 { acc <- 1 } else { 0 }'))).toThrow(discarded);
  });

  it('a value on one path and a fall-through on another is an error', () => {
    expect(() => compileSource(body('if i == 0 { return i }\n acc <- i'))).toThrow(/write 'return self'/);
  });
});

describe('self as a value — validation', () => {
  // The actor's own address, anywhere a value goes (notes/actors-not-classes-2026-11-18.md).
  it('is a value outside return position too', () => {
    expect(() => compileSource('@go = { x = self\n return 1 }\n')).not.toThrow();
    expect(() => compileSource('@go = { return [self] }\n')).not.toThrow();
  });

  it('can be one of several return values', () => {
    expect(() => compileSource('@go = { return (self, 7) }\n')).not.toThrow();
    expect(() => compileSource('@go = { return self, 7 }\n')).not.toThrow();
    expect(() => compileSource('@go = { return (me: self, n: 7) }\n')).not.toThrow();
  });
});

describe('<- as an expression — validation', () => {
  it('can\'t be a value on the right of `??`, which may not run', () => {
    expect(() => compileSource('a *Integer = 0\n@go! = { x Integer = a ?? (a <- 1)\n return x }\n')).toThrow(/right of '\?\?'/);
  });

  it('the left side must be a cell', () => {
    expect(() => compileSource('a *Integer = 0\n@go = { x Integer = 1 + a <- 2\n return x }\n')).toThrow(/left side of '<-' must be a cell/);
  });

  it('a non-cell target is an error', () => {
    expect(() => compileSource('@go = (a Integer) { return a <- 2 }\n')).toThrow(/only '\*Type' variables/);
  });
});

describe('! functions — runtime', () => {
  const script = `
    // <- as a value
    a *Integer = 0
    b *Integer = 0
    @p *Integer = 0

    @ret! = { return a <- 5 }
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
    @branch! = (c Boolean) {
      x Integer = if (c) a <- 8 else 0
      return (x, a)
    }

    // an anonymous function in a '=> (Integer)' slot
    run! = (f () => (Integer)) { return f() }
    @go! = {
      n Integer = run!(() -> {
        a <- 5
        v Integer = a + 1
        return v
      })
      return (n, a)
    }

    // an untracked published cell, logged from a read-only function
    untracked @log *Text = ""
    untracked @write. = (m Text) { @log <- @log + m }
    @get = {
      @write("x")...
      return 1
    }
    @read = { return @log }

    // ! function — return paths
    type Flag(untracked: Boolean)

    acc *Integer = 0
    held *Integer = 5
    log *Integer = 0

    bump! = (i Integer) { acc <- acc + i }

    next! = (v Integer) {
      log <- log * 10 + v
      return v
    }

    @inc! = (i Integer) { acc <- acc + i }

    @explicit! = (i Integer) {
      acc <- acc + i
      return self
    }

    @take! = {
      v Integer = acc
      acc <- 0
      return v
    }

    @guarded! = (i Integer) {
      if i == 0 { return }
      acc <- acc + i
    }

    @every! = (c Boolean) {
      if c {
        acc <- 1
        return self
      }
      return self
    }

    @either! = (c Boolean) {
      acc <- 1
      if c { return acc }
      return self
    }

    @tailIf! = (c Boolean) {
      if c {
        acc <- 1
        bump!(2)
      }
    }

    @branches! = (c Integer) {
      if c == 1 {
        acc <- 10
      } else if c == 2 {
        acc <- 20
      } else {
        acc <- 30
      }
    }

    @arrow! = (i Integer) -> acc <- acc + i

    @lineal!
      =
      acc <- acc + 1

    @valueBranch! = (c Boolean) {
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

    @notEqual = (n Integer) {
      r Boolean = n!=1
      return r
    }

    @keyReply = { return untracked: 1 }

    @keyParam = (untracked: u Integer) { return u }

    keyed = (untracked: u Integer) { return u }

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

    runEach! = (f (Integer) => ()) { f(2) }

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

    #hit! = (i Integer) { acc <- acc + i }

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

    first = (i Integer) { return i + 10 }

    @shadowsLate = { return first(2) as Integer }

    // a writing type field
    type Act(Integer, run!: (value: Integer) => (out: Integer))

    @go5! = (a: Act) {
      (arg) = a
      out: Integer = a.run!(arg)
      return result: out
    }
  `;

  it.each([
    ['ret!', [5], ['Integer']],
    ['regroup!', [3, 3], ['Integer', 'Integer']],
    ['inList!', [1, 2], ['Integer', 'Integer']],
    ['chain!', [9], ['Integer']],
    ['operand!', [5], ['Integer']],
    ['published!', [6], ['Integer']],
    ['local', [7], ['Integer']],
  ])('%s yields the cell\'s new value', async (op, re, ty) => {
    await expectBehavior(script,
      { input: { id: '1', op, from: 'c' } },
      { output: { id: '1', re, 'ty': ty, to: 'c' } },
    );
  });

  it('<- as a value — a write in an `if` branch runs only on that branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'branch!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [8, 8], 'ty': ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: [[false], 'branch!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '2', re: [0, 8], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  // ── Runtime ──────────────────────────────────────────────────────────────────

  it('an anonymous function in a `=> (Integer)` slot — writes, and returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go!', from: 'c' } },
      { output: { id: '1', re: [6, 5], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('an untracked published cell, logged from a read-only function — takes the write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['x'], 'ty': ['Text'], to: 'c' } },
    );
  });

  it('! function — return paths — falling off the end returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'inc!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — the write takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'inc!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: [[2], 'inc!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: 'total', from: 'c' } },
      { output: { id: '3', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `return self` returns self, even when it is the only path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'explicit!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — `return v` returns v', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'inc!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'take!', from: 'c' } },
      { output: { id: '2', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a bare `return` exits as falling off the end does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'guarded!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [0], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — every path may return self explicitly, and a write in a returning branch takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'every!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — value on one path, explicit self on another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'either!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[false], 'either!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — a write and a call in a tail `if` take effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'tailIf!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a tail `if` not taken returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'tailIf!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [0], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it.each([[1, 10], [2, 20], [3, 30]])('a tail `if`/`else if`/`else` takes one branch: %i', async (c, expected) => {
    await expectBehavior(script,
      { input: { id: '1', op: [[c], 'branches!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [expected], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a final write in arrow form is a statement', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'arrow!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a lineal `!` function returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lineal!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — a write in a value-returning branch takes effect', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'valueBranch!'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a private `!` function runs, called with its bang', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaPrivate!', from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a bare tail `self` in a read-only function is an ordinary tail return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'me', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — `return self` in a read-only function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'meExplicit', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — `foo` and `foo!` are distinct', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'same', from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'same!', from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
    );
  });

  it('! function — return paths — `!=` is still not-equal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'notEqual'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: [true], 'ty': ['Boolean'], to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a reply key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyReply', from: 'c' } },
      { output: { id: '1', re: [{ untracked: 1 }], 'ty': [{ untracked: 'Integer' }], to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a param key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ untracked: 3 }], 'keyParam'], 'ty': [[{ untracked: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a named argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyArg', from: 'c' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `untracked` works as a type field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyField', from: 'c' } },
      { output: { id: '1', re: [true], 'ty': ['Boolean'], to: 'c' } },
    );
  });

  it('! function — return paths — a `<-` chain stays on its target: a ends up holding c, b is only read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'stays!', from: 'c' } },
      { output: { id: '1', re: [9, 5], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — every link of a `<-` chain runs, in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ordered!', from: 'c' } },
      { output: { id: '1', re: [12], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — the right side of `<-` takes a whole expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole!', from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `&name!` passes a `!` function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'passes!', from: 'c' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `return` on a local cell returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localCell', from: 'c' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `&name!` works with `over`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'passesToOver!', from: 'c' } },
      { output: { id: '1', re: [[1, 2], 12], 'ty': ['List[Integer]', 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `#x!(…)` self-calls run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hashCall!', from: 'c' } },
      { output: { id: '1', re: [5], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `return #x()` returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'hashReturned', from: 'c' } },
      { output: { id: '1', re: [8], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — `return` takes a bare builtin', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'builtinReturned', from: 'c' } },
      { output: { id: '1', re: ['HI'], 'ty': ['Text'], to: 'c' } },
    );
  });

  it('! function — return paths — `@x(…)` self-calls run in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'selfCalls!', from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a `@x!(…)` self-call yields its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'selfCallValue!', from: 'c' } },
      { output: { id: '1', re: [4, 0], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a `@x(…)` self-call reads', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'inc!'], 'ty': [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'selfCallRead', from: 'c' } },
      { output: { id: '2', re: [3], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '3', op: 'selfCallReturned', from: 'c' } },
      { output: { id: '3', re: [3], 'ty': ['Integer'], to: 'c' } },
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
      { input: { id: '1', op, from: 'c' } },
      { output: { id: '1', re: [expected], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a chain in tail position returns self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'chainTail!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'total', from: 'c' } },
      { output: { id: '2', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('! function — return paths — a function named like a builtin shadows it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shadowsEarly', from: 'c' } },
      { output: { id: '1', re: [11], 'ty': ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'shadowsLate', from: 'c' } },
      { output: { id: '2', re: [12], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a writing type field — is invoked at the address it holds', async () => {
    await expectBehavior(script,
      { input: { id: '50', op: [[{ a: [200, { 'run!': '#<caller:cb>' }] }], 'go5!'], 'ty': [[{ a: ':Act' }]], from: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: [[200], 'cb'], to: 'caller:cb' }) },
      { input: { id: '1', re: [{ out: 999 }], 'ty': [{ out: 'Integer' }] } },
      { output: expect.objectContaining({ id: '50', re: [{ result: 999 }], 'ty': [{ result: 'Integer' }], to: 'caller' }) },
    );
  });
});

describe('chains — validation', () => {
  const POP = `
    type Item(name: Text)
    C = *{
      n *Integer = 0
      @pop! = {
        n <- n + 1
        return Item(name: "x")
      }
    }
  `;

  describe('from a call on this actor', () => {
    const body = (lines) => `a *Integer = 0\nbump! = (i Integer) { a <- a + i }\n@add! = (i Integer) { a <- a + i }\n@pop! = {\n  a <- 0\n  return a\n}\nhidden! = { a <- 1 }\n@total = { return a }\n@go! = {\n  ${lines}\n}\n`;

    it.each([
      ['a private head', 'bump!(1).add!(2)'],
      ['a public head', '@add!(1).add!(2)'],
      ['a value at the end', 'v Integer = bump!(1).total()\n  return v'],
      ['a member read at the end', 'v Integer = bump!(1).total\n  return v'],
      ['a returned chain', 'return bump!(1).add!(2).total()'],
    ])('accepts %s', (_, lines) => {
      expect(() => compileSource(body(lines))).not.toThrow();
    });

    it('a head that returns a value can\'t be chained on', () => {
      expect(() => compileSource(body('v Integer = @pop!().total()\n  return v'))).toThrow(/'@pop!' returns a value here.*bind it first/);
    });

    it('a member must be public', () => {
      expect(() => compileSource(body('bump!(1).hidden!()'))).toThrow(/'hidden!' isn't a public function/);
    });

    it('a member must exist', () => {
      expect(() => compileSource(body('bump!(1).nope!()'))).toThrow(/'nope!' isn't a public function/);
    });

    it.each([
      ['an operand', 'v Integer = 1 + bump!(1).total()\n  return v'],
      ['a condition', 'if bump!(1).total() == 1 { a <- 2 }'],
      ['a loop condition', 'repeat while bump!(1).total() == 1 { a <- 2 }'],
    ])('must be a whole value, not %s', (_, lines) => {
      expect(() => compileSource(body(lines))).toThrow(/can't start from 'bump!.*bind it first/);
    });

    it('a local function can\'t start one', () => {
      expect(() => compileSource(body('f! = { a <- 1 }\n  f!().add!(1)'))).toThrow(/can't start from 'f!/);
    });

    it('its effect counts', () => {
      expect(() => compileSource(`a *Integer = 0\n@add! = { a <- 1 }\n@total = { return a }\n@go = { return @add!().total() }\n`)).toThrow(/'@go' writes/);
    });

    it('a discarded read at the end is reported', () => {
      expect(() => compileSource(body('bump!(1).total()'))).toThrow(/The value of '@total\(\)' is discarded/);
    });
  });

  it('a value-returning `!` call on a new actor can\'t be chained on', () => {
    expect(() => compileSource(`${POP}
      @go = {
        n Text = C().pop!().name
        return n
      }
    `)).toThrow(/returns a value here.*bind it first/);
  });

  it('a value-returning `!` call on a held actor can\'t be chained on', () => {
    expect(() => compileSource(`${POP}
      @go = {
        c = C()
        n Text = c.pop!().name
        return n
      }
    `)).toThrow(/returns a value here.*bind it first/);
  });
});

describe('a `!` function by name', () => {
  const FILE = 'x *Integer = 0\nbump! = { x <- 1 }\n';

  it('`&name!` is the reference form', () => {
    expect(() => compileSource(`${FILE}run! = (f () => ()) { f() }\n@go! = {\n  run!(&bump!)\n  return x\n}\n`)).not.toThrow();
  });

  it('a bare name asks for `&`', () => {
    expect(() => compileSource(`${FILE}run! = (f () => ()) { f() }\n@go! = {\n  run!(bump!)\n  return x\n}\n`)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a return', () => {
    expect(() => compileSource(`${FILE}run = (f () -> ()) { return f() }\n@go = { return run(bump!) }\n`)).toThrow(/use &bump! to pass by reference/);
  });

  it('a bare name asks for `&` in a function named like a builtin', () => {
    expect(() => compileSource(`${FILE}take = (f () -> ()) { f() }\n@go = {\n  take(bump!)\n  return 1\n}\n`)).toThrow(/use &bump! to pass by reference/);
  });

  it('`&a!=b` is still not-equal', () => {
    expect(() => compileSource('f = { return 1 }\n@go = {\n  r Boolean = &f!=&f\n  return r\n}\n')).not.toThrow();
  });

  it('taking a reference to a writer counts as a write', () => {
    expect(() => compileSource('x *Integer = 0\nnext! = (i Integer) {\n  x <- i\n  return i\n}\n@go = {\n  r List[Integer] = over([1], &next!)\n  return r\n}\n')).toThrow(/'@go' writes \(&next!\)/);
  });

  it('a `!` function on a `#` name is passed the same way', () => {
    expect(() => compileSource('x *Integer = 0\n#hit! = { x <- 1 }\n@go! = {\n  #hit!()\n  return x\n}\n')).not.toThrow();
  });

  describe('in a `->` slot', () => {
    const rejected = /takes a read-only function here, but '&\S+' writes/;

    it('rejects a `!` function', () => {
      expect(() => compileSource(`${FILE}take = (f () -> ()) { f() }\n@go = {\n  take(&bump!)\n  return 1\n}\n`)).toThrow(rejected);
    });

    it('rejects a silent function', () => {
      expect(() => compileSource(`x *Integer = 0\nfire. = { x <- 1 }\nrun = (f () -> ()) { f() }\n@go = {\n  run(&fire.)\n  return 1\n}\n`)).toThrow(rejected);
    });

    it('rejects a `=>` param passed on', () => {
      expect(() => compileSource('run = (f () -> ()) { f() }\n@go! = (g () => ()) {\n  run(&g)\n  g()\n}\n')).toThrow(rejected);
    });

    it('rejects one on a class method', () => {
      expect(() => compileSource(`${FILE}C = *{\n  @run = (f () -> ()) { return 1 }\n}\n@go! = {\n  c = C()\n  n Integer = c.run(&bump!)\n  return n\n}\n`)).toThrow(rejected);
    });

    it('rejects one on a named param', () => {
      expect(() => compileSource(`${FILE}run = (f: () -> ()) { f() }\n@go = {\n  run(f: &bump!)\n  return 1\n}\n`)).toThrow(rejected);
    });

    it('rejects one in a return', () => {
      expect(() => compileSource(`${FILE}run = (f () -> ()) { return f() }\n@go = { return run(&bump!) }\n`)).toThrow(rejected);
    });

    it('rejects one in a doc param', () => {
      expect(() => compileSource(`use Svc = "./svc" as *() -> { run (f: () -> ()) -> (n: Integer) }\n${FILE}@go! = {\n  s = Svc()\n  :n Integer = s.run(f: &bump!)\n  return :n\n}\n`)).toThrow(rejected);
    });

    it('accepts a read-only function', () => {
      expect(() => compileSource('get = { return 1 }\nrun = (f () -> ()) { return f() }\n@go = { return run(&get) }\n')).not.toThrow();
    });

    it('accepts an untracked function', () => {
      expect(() => compileSource('untracked n *Integer = 0\nuntracked note! = { n <- 1 }\nrun = (f () -> ()) { return f() }\n@go = { return run(&note!) }\n')).not.toThrow();
    });
  });

  it('a `!` function declared in a body can\'t be passed by reference yet', () => {
    expect(() => compileSource('run! = (f () => ()) { f() }\n@go! = {\n  m *Integer = 0\n  f! = { m <- 1 }\n  run!(&f!)\n  return m\n}\n')).toThrow(/'&f!' — a '!' function declared in a body can't be passed by reference yet/);
  });
});

describe('a function named like a builtin', () => {
  it('shadows it, before and after its declaration', () => {
    expect(() => compileSource('@a = { return first(1) }\nfirst = (i Integer) { return i + 1 }\n@b = { return first(2) }\n')).not.toThrow();
  });

  it('leaves the method form alone', () => {
    expect(() => compileSource('first = (i Integer) { return i + 1 }\n@a = { return Text.first("abc") }\n')).not.toThrow();
  });

  it('the builtin reports a wrong argument count', () => {
    expect(() => compileSource('@go = { return Text.take("abc") }\n')).toThrow(/'take' takes 2 arguments, got 1/);
    expect(() => compileSource('@go = { return Text.slice("abc") }\n')).toThrow(/'slice' takes 2 to 3 arguments, got 1/);
    expect(() => compileSource('@go = {\n  x Text = Text.take("abc")\n  return x\n}\n')).toThrow(/'take' takes 2 arguments, got 1/);
  });
});

describe('effect arrows in signatures', () => {
  const widget = (entry) => ({ remotes: [{ path: 'Widget', service: { public: entry } }] });
  const useWidget = 'use Widget\n@go. = { x Integer = 1 }\n';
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
    expect(() => compileSource(useWidget, widget(entry))).not.toThrow();
  });

  it.each([
    ['a read', { 'log.': [{ args: ['Text'], writes: false }] }],
    ['no claim', { 'log.': [{ args: ['Text'] }] }],
  ])('no reply and %s is an error', (_, entry) => {
    expect(() => compileSource(useWidget, widget(entry))).toThrow(/has nothing to read/);
  });

  it.each([
    ['(Integer) -> self'],
    ['(Integer) => self'],
    ['(Integer) => (Integer)'],
    ['(Integer) ~> (Integer)'],
    ['(Integer) => .'],
  ])('function type `%s` is valid', (type) => {
    expect(() => compileSource(`@a = (cb: ${type}) -> result: 1\n`)).not.toThrow();
  });

  it.each([
    ['(Integer) -> .', /has nothing to read/],
    ['(Integer) ~> .', /has nothing to read/],
    ['(Integer) ~> self', /has nothing to read/],
    ['(Integer) -> (self)', /./],
  ])('function type `%s` is an error', (type, message) => {
    expect(() => compileSource(`@a = (cb: ${type}) -> result: 1\n`)).toThrow(message);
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
    expect(() => compileSource('@go = {\n  untracked Integer = 1\n  return untracked\n}\n')).toThrow();
    expect(() => compileSource('@go = (untracked Integer) { return 1 }\n')).toThrow();
  });

  it('a local bound by a bare named param `untracked:` can\'t be read', () => {
    expect(() => compileSource('@go = (untracked: Integer) { return untracked }\n')).toThrow();
  });

  it('a function may be named `@untracked` or `#untracked`', () => {
    expect(() => compileSource('@untracked = { return 1 }\n')).not.toThrow();
    expect(() => compileSource('#untracked = { return 1 }\n@go = { return 1 }\n')).not.toThrow();
  });

  it('a doc entry `untracked (…)` is a function with that name', () => {
    const p = parseInterface('{ untracked () -> (Integer) }');
    expect(p.untracked[0].effect).toBe('read');
    expect(p.__untracked).toBeUndefined();
  });

  it('a member named `untracked` can be called', () => {
    expect(() => compileSource('use Svc\n@go = {\n  :n Integer = Svc.untracked()\n  return :n\n}\n',
      { remotes: [{ path: 'Svc', service: { public: { untracked: [{ re: [{ n: 'Integer' }], writes: false }] } } }] })).not.toThrow();
  });

  it('an effect arrow is only for signatures', () => {
    expect(() => compileSource('@a = (i Integer) => i\n')).toThrow(/only for signatures/);
    expect(() => compileSource('@a = (i Integer) ~> i\n')).toThrow(/only for signatures/);
  });

  it('a generated doc states each function\'s effect', () => {
    const { interface: doc } = compileSource(`
      a *Integer = 0
      @inc! = (i Integer) { a <- a + i }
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
      use Svc = "./svc" as *() -> { guess () ~> (n: Integer) }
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
    const { output } = compileSource('use Logger\n@go. = { Logger.log("x")... }\n',
      { remotes: [{ path: 'Logger', service: { public: { log: [{ args: ['Text'], writes: true }] } } }] });
    expect(output).toBeTruthy();
  });

  it('`...` still needs a silent function', () => {
    expect(() => compileSource('use Logger\n@go. = { Logger.get("x")... }\n',
      { remotes: [{ path: 'Logger', service: { public: { get: [{ args: ['Text'], re: ['Integer'], writes: false }] } } }] })).toThrow(/needs a silent/);
  });
});

describe('effect enforcement', () => {
  const REMOTE = 'use Svc\n';
  const docs = (service) => ({ remotes: [{ path: 'Svc', service }] });

  it('a function that writes must say so', () => {
    expect(() => compileSource('a *Integer = 0\n@go = { a <- 1\n return 1 }\n')).toThrow(/'@go' writes \(a <- …\), so it must be named '@go!' or '@go\.'/);
  });

  it('a local cell doesn\'t count', () => {
    expect(() => compileSource('@go = {\n  a *Integer = 0\n  a <- 1\n  return a\n}\n')).not.toThrow();
  });

  it('a param cell does', () => {
    expect(() => compileSource('@go = (x *Integer) { x <- 1\n return 1 }\n')).toThrow(/'@go' writes/);
  });

  it('the effect spreads through calls', () => {
    expect(() => compileSource('a *Integer = 0\nbump! = { a <- 1 }\n@go = { bump!()\n return 1 }\n')).toThrow(/'@go' writes \(bump!\(…\)\)/);
  });

  it('a silent call counts', () => {
    expect(() => compileSource('a *Integer = 0\nfire. = { a <- 1 }\n@go = { fire...\n return 1 }\n')).toThrow(/'@go' writes/);
  });

  it('a named local function answers for its name', () => {
    expect(() => compileSource('a *Integer = 0\n@go! = {\n  f = (i Integer) { a <- i }\n  f(1)\n}\n')).toThrow(/'f' writes/);
  });

  it('an anonymous function\'s writes belong to the function defining it', () => {
    expect(() => compileSource('a *Integer = 0\n@go = { x = over([1]) |v| { a <- v }\n return 1 }\n')).toThrow();
  });

  it('a public parent is found: overriding its `!` needs no write', () => {
    expect(() => compileSource('@P = *{\n  n *Integer = 0\n  @g! = { n <- 1 }\n}\n@U = @P ^ *{ @g! = { return self } }\n')).not.toThrow();
  });

  it('a public class is found: writing a fresh actor of it is no write', () => {
    expect(() => compileSource('@C = *{\n  n *Integer = 0\n  @g! = { n <- 1 }\n}\n@go = {\n  c = @C()\n  c.g!()\n  return 1\n}\n')).not.toThrow();
  });

  describe('discarded reads on typed receivers', () => {
    const CLASSES = `
      C = *{
        @g = { return 1 }
        @quiet = { b Integer = 1 }
      }
      U = C ^ *{}
    `;

    it('a typed param', () => {
      expect(() => compileSource(`${CLASSES}\n@go = (c C) {\n  c.g()\n  return 1\n}\n`)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a write-capability param', () => {
      expect(() => compileSource(`${CLASSES}\n@go = (c *C) {\n  c.g()\n  return 1\n}\n`)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a class param', () => {
      expect(() => compileSource(`${CLASSES}\nD = *(c C) {\n  @go = {\n    c.g()\n    return 1\n  }\n}\n`)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('a member inherited by the param\'s class', () => {
      expect(() => compileSource(`${CLASSES}\n@go = (u U) {\n  u.g()\n  return 1\n}\n`)).toThrow(/The value of '\.g\(\)' is discarded/);
    });

    it('nothing to lose: a function with no value', () => {
      expect(() => compileSource(`${CLASSES}\n@go = (c C) {\n  c.quiet()\n  return 1\n}\n`)).not.toThrow();
    });
  });

  it('a `!` function that never writes is an error', () => {
    expect(() => compileSource('@go! = { return 1 }\n')).toThrow(/'@go!' never writes/);
  });

  it('an override may be purer than the function it overrides', () => {
    expect(() => compileSource(`
      Base = *{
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
    expect(() => compileSource('get = { return 1 }\n@go = {\n  get()\n  return 2\n}\n')).toThrow(/The value of 'get\(\)' is discarded/);
  });

  it('writes to an actor created here don\'t count', () => {
    expect(() => compileSource(`
      C = *{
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
      C = *{
        a *Integer = 0
        @inc! = { a <- 1 }
      }
      keep = (c C) { return 1 }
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
      C = *{
        a *Integer = 0
        @inc! = { a <- 1 }
      }
      c = C()
      @go = { c.inc!()\n return 1 }
    `)).toThrow(/'@go' writes/);
  });

  it('a foreign writer counts, by its arrow', () => {
    expect(() => compileSource(`${REMOTE}@go = { Svc.sort(1)\n return 1 }\n`, docs({ public: { sort: [{ args: ['Integer'], re: [':*'], writes: true }] } }))).toThrow(/'@go' writes/);
  });

  it('a foreign read doesn\'t count, even with a bang in its name', () => {
    expect(() => compileSource(`${REMOTE}@go = {\n  :n Integer = Svc.uniq!()\n  return :n\n}\n`, docs({ public: { 'uniq!': [{ re: [{ n: 'Integer' }], writes: false }] } }))).not.toThrow();
  });

  it('a purported read counts as a read', () => {
    expect(() => compileSource(`${REMOTE}@go = {\n  :n Integer = Svc.get()\n  return :n\n}\n`, docs({ public: { get: [{ re: [{ n: 'Integer' }] }] } }))).not.toThrow();
  });

  describe('calling a `~>`', () => {
    const SVC = 'use Svc = "./svc" as *() -> { guess () ~> (n: Integer) }\ns = Svc()\n';
    const reads = '  :n Integer = s.guess()\n  x Integer = n\n';

    it('a `!` function may rest on it alone', () => {
      expect(() => compileSource(`${SVC}@a! = {\n${reads}}\n`)).not.toThrow();
    });

    it('a `!` function may rest on an own function that calls it', () => {
      expect(() => compileSource(`${SVC}helper = {\n  :n Integer = s.guess()\n  return :n\n}\n@a! = {\n  :n Integer = helper()\n  x Integer = n\n}\n`)).not.toThrow();
    });

    it('a silent function may rest on it alone', () => {
      expect(() => compileSource(`${SVC}@a. = {\n${reads}}\n`)).not.toThrow();
    });

    it('a claim crosses classes and locals, until nothing changes', () => {
      const { interface: doc } = compileSource(`
        use Svc = "./svc" as *() -> {
          guess () ~> (n: Integer)
          sure () -> (n: Integer)
        }
        @C = *{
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
        D = *{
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
        @viaParam = (c @C) {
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
      const { interface: doc } = compileSource(`${SVC}
        @Pub = *{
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
      expect(() => compileSource(`${SVC}
        C = *{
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
      const { interface: doc } = compileSource(`${SVC}
        p = (i Integer) {
          if i == 0 {
            :n Integer = s.guess()
            return n
          }
          return q(i)
        }
        q = (i Integer) { return p(i - 1) }
        @go = {
          v Integer = q(1)
          return v
        }
      `);
      expect(opIn(doc.service, 'go')[0]).not.toHaveProperty('writes');
    });

    it('`!` and `.` keep `=>` in their docs', () => {
      const { interface: doc } = compileSource(`${SVC}@a! = {\n${reads}}\n@b. = {\n${reads}}\n`);
      expect(opIn(doc.service, 'a!')).toEqual([{ re: [':*'], writes: true }]);
      expect(opIn(doc.service, 'b.')).toEqual([{ writes: true }]);
    });
  });

  it('a `->` param rejects a writing function', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run = (f (Integer) -> (Integer)) { return f(1) }
      @go! = {
        n Integer = run((i Integer) { a <- i\n return i })
        return n
      }
    `)).toThrow(/takes a read-only function/);
  });

  describe('`->` slots', () => {
    const WRITER = '() -> { a <- 1 }';
    const CLASSES = `
      type R(f: () -> (), g!: () => ())
      a *Integer = 0
      C = *(f: () -> ()) {
        @take = (f () -> ()) { return 1 }
        @give! = (f () => ()) { f() }
      }
      D = C ^ *{}
    `;
    const body = (lines) => `${CLASSES}\n@go! = (c C) {\n  a <- 0\n  ${lines}\n}\n`;
    const service = '{ take (f: () -> ()) -> (n: Integer)\n pos (() -> ()) -> (n: Integer)\n give (f: () => ()) => self }';
    const remote = (lines) => `use Svc = "./svc" as *() -> ${service}\na *Integer = 0\n@go! = {\n  a <- 0\n  s = Svc()\n  ${lines}\n}\n`;

    it.each([
      ['a type field', `r = R(f: ${WRITER}, g!: () -> { a <- 2 })`],
      ['a class method', `n Integer = c.take(${WRITER})`],
      ['a class param', `x = C(f: ${WRITER})`],
      ['an inherited class param', `x = D(f: ${WRITER})`],
    ])('rejects a writing function in %s', (_, lines) => {
      expect(() => compileSource(body(lines))).toThrow(/takes a read-only function/);
    });

    it.each([
      ['named', `:n Integer = s.take(f: ${WRITER})`],
      ['positional', `:n Integer = s.pos(${WRITER})`],
    ])('rejects a writing function in a %s doc param', (_, lines) => {
      expect(() => compileSource(remote(lines))).toThrow(/takes a read-only function/);
    });

    it('accepts a writing function in a `=>` slot', () => {
      expect(() => compileSource(body(`r = R(f: () -> { b Integer = 1 }, g!: ${WRITER})`))).not.toThrow();
      expect(() => compileSource(body(`c.give!(${WRITER})`))).not.toThrow();
      expect(() => compileSource(remote(`s.give(f: ${WRITER})`))).not.toThrow();
    });

    it('accepts a reading function in a `->` slot', () => {
      expect(() => compileSource(body('n Integer = c.take(() -> { b Integer = 1 })'))).not.toThrow();
    });

    it('reads the slot\'s own arrow, not one inside its params', () => {
      expect(() => compileSource(`
        a *Integer = 0
        run! = (f (g: () -> ()) => ()) { a <- 1 }
        @go! = { run!((g) -> { a <- 1 }) }
      `)).not.toThrow();
    });
  });

  describe('`!` functions declared in a body', () => {
    const inBody = (lines) => `n *Integer = 0\n@go! = {\n  n <- 0\n  ${lines}\n}\n`;

    it('a tail value is an error', () => {
      expect(() => compileSource(inBody('f! = {\n    n <- 1\n    n\n  }\n  f!()'))).toThrow("'f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
    });

    it('a bare tail `self` is an error', () => {
      expect(() => compileSource(inBody('f! = {\n    n <- 1\n    self\n  }\n  f!()'))).toThrow(/'f!' returns self by falling off the end/);
    });

    it('a value on one path and a fall-through on another is an error', () => {
      expect(() => compileSource(inBody('f! = (b Boolean) {\n    n <- 1\n    if b { return 1 }\n  }\n  f!(true)'))).toThrow(/'f!' returns a value on one path/);
    });

    it('never writing is an error', () => {
      expect(() => compileSource(inBody('f! = { return 1 }\n  v Integer = f!()'))).toThrow(/'f!' never writes/);
    });

    it('writing through a `=>` param, a sibling, or a held actor is a write', () => {
      expect(() => compileSource(inBody('f! = (g () => ()) { g() }'))).not.toThrow();
      expect(() => compileSource('@go = {\n  m *Integer = 0\n  f! = { m <- 1 }\n  h! = { f!() }\n  h!()\n  return m\n}\n')).not.toThrow();
      expect(() => compileSource('C = *{\n  k *Integer = 0\n  @g! = { k <- 1 }\n}\n@go = {\n  c = C()\n  f! = { c.g!() }\n  f!()\n  return 1\n}\n')).not.toThrow();
    });

    it('a write to the enclosing function\'s own cell needs `!` on the name, but not on the enclosing function', () => {
      expect(() => compileSource('@go = {\n  m *Integer = 0\n  f! = { m <- 1 }\n  f!()\n  return m\n}\n')).not.toThrow();
      expect(() => compileSource('@go = {\n  m *Integer = 0\n  f = { m <- 1 }\n  f()\n  return m\n}\n')).toThrow(/'f' writes/);
    });

    it('a write past the enclosing function makes it a writer too', () => {
      expect(() => compileSource('n *Integer = 0\n@go = {\n  f! = { n <- 1 }\n  f!()\n  return 1\n}\n')).toThrow(/'@go' writes/);
    });
  });

  it('a `=>` param accepts one, and calling it counts as a write', () => {
    expect(() => compileSource(`
      a *Integer = 0
      run! = (f (Integer) => (Integer)) { return f(1) }
      @go! = {
        n Integer = run!((i Integer) { a <- i\n return i })
        return n
      }
    `)).not.toThrow();
    expect(() => compileSource('run = (f (Integer) => (Integer)) { return f(1) }\n@go = { return 1 }\n')).toThrow(/'run' writes/);
  });

  it('a class that writes while constructing must be `!`', () => {
    const source = (name) => `${REMOTE}${name} = *{\n  Svc.ping!()\n  @get = { return 1 }\n}\n@go = { return 1 }\n`;
    expect(() => compileSource(source('W'), docs({ public: { 'ping!': [{ re: [':*'], writes: true }] } }))).toThrow(/Class 'W' writes/);
  });

  it('a file constructor\'s alias and arrow must agree', () => {
    expect(() => compileSource('use Widget = "./w" as *(a: Integer) => { get () -> (n: Integer) }\n@go = { return 1 }\n')).toThrow(/alias must be 'Widget!'/);
    expect(() => compileSource('use Widget! = "./w" as *(a: Integer) -> { get () -> (n: Integer) }\n@go = { return 1 }\n')).toThrow(/can't carry '!'/);
  });
});

describe('a fresh actor writes only itself — validation', () => {
  const SVC = 'use Svc = "./svc" as {\n  ping! () => self\n  Thing *() -> { poke! () => self }\n}\n';
  const W = (body) => `${SVC}W = *{\n  n *Integer = 0\n  @hit! = { ${body} }\n}\n`;

  it('a call that writes only the fresh actor isn\'t a write', () => {
    expect(() => compileSource(`${W('n <- 1')}@go = {\n  w = W()\n  w.hit!()\n  return 1\n}\n`)).not.toThrow();
  });

  it('a call that writes past the fresh actor is', () => {
    expect(() => compileSource(`${W('Svc.ping!()')}@go = {\n  w = W()\n  w.hit!()\n  return 1\n}\n`)).toThrow(/'@go' writes \(w\.hit!\(…\)\)/);
  });

  it('through its own function, too', () => {
    const src = `${SVC}W = *{\n  @hit! = { @out!() }\n  @out! = { Svc.ping!() }\n}\n@go = {\n  w = W()\n  w.hit!()\n  return 1\n}\n`;
    expect(() => compileSource(src)).toThrow(/'@go' writes/);
  });

  it('a fresh actor of a dependency\'s class always counts', () => {
    expect(() => compileSource(`${SVC}@go = {\n  t = Svc.Thing()\n  t.poke!()\n  return 1\n}\n`)).toThrow(/'@go' writes/);
  });

  it('a constructor calling its own function that writes only itself doesn\'t write', () => {
    expect(() => compileSource(`${W('n <- 1')}V = W ^ *{\n  @hit!()\n}\n@go = { return 1 }\n`)).not.toThrow();
  });

  it('a constructor calling its own function that writes past it does', () => {
    expect(() => compileSource(`${SVC}W = *{\n  @hit! = { Svc.ping!() }\n  @hit!()\n}\n@go = { return 1 }\n`)).toThrow(/Class 'W' writes \(@hit!\(…\)\) while constructing/);
  });
});

describe('an anonymous function in a `=>` slot — validation', () => {
  const slot = (result, fn) => `a *Integer = 0\nrun! = (f () => ${result}) { a <- 0 }\n@go! = {\n  run!(${fn})\n}\n`;

  it('has no tail return', () => {
    expect(() => compileSource(slot('(Integer)', '() -> {\n    a <- 1\n    2\n  }'))).toThrow(/has no tail return.*Did you mean 'return'/);
  });

  it('gives a value with `return`', () => {
    expect(() => compileSource(slot('(Integer)', '() -> {\n    a <- 1\n    return 2\n  }'))).not.toThrow();
  });

  it('falling off the end returns self, which a value slot refuses', () => {
    expect(() => compileSource(slot('(Integer)', '() -> { a <- 1 }'))).toThrow(/returns a value here.*falls off the end, which returns self/);
  });

  it('a `=> self` slot takes falling off the end, and a tail write', () => {
    expect(() => compileSource(slot('self', '() -> { a <- 1 }'))).not.toThrow();
    expect(() => compileSource(slot('self', '(i) -> a <- 1'))).not.toThrow();
  });

  it('a `=> self` slot refuses a value', () => {
    expect(() => compileSource(slot('self', '() -> {\n    a <- 1\n    return 2\n  }'))).toThrow(/returns self here.*returns a value/);
  });

  it('a `=> .` slot refuses a value', () => {
    expect(() => compileSource(slot('.', '() -> {\n    a <- 1\n    return 2\n  }'))).toThrow(/takes a silent function here/);
  });

  it('a `->` slot keeps its tail return', () => {
    expect(() => compileSource('run = (f () -> (Integer)) { return f() }\n@go = {\n  n Integer = run(() -> { return 2 })\n  return n\n}\n')).not.toThrow();
  });
});

describe('untracked', () => {
  it('a write to an untracked cell doesn\'t count', () => {
    expect(() => compileSource('untracked hits *Integer = 0\n@go = { hits <- 1\n return 1 }\n')).not.toThrow();
  });

  it('a write to an untracked published cell doesn\'t count, from its own actor', () => {
    expect(() => compileSource('untracked @log *Text = ""\n@get = {\n  @log <- @log + "x"\n  return 1\n}\n')).not.toThrow();
    expect(() => compileSource('untracked @log *Text = ""\nuntracked @write. = (m Text) { @log <- @log + m }\n@get = {\n  @write("x")...\n  return 1\n}\n')).not.toThrow();
  });

  it('a call to an untracked function doesn\'t count', () => {
    expect(() => compileSource('untracked log *Integer = 0\nuntracked write. = (m Integer) { log <- m }\n@go = { write(1)...\n return 1 }\n')).not.toThrow();
  });

  it('a call to an untracked nested actor doesn\'t count', () => {
    expect(() => compileSource(`
      Logger = *{
        n *Integer = 0
        @add! = { n <- 1 }
      }
      untracked audit = Logger()
      @go = { audit.add!()\n return 1 }
    `)).not.toThrow();
  });

  it('an untracked function can only write untracked state', () => {
    expect(() => compileSource('a *Integer = 0\nuntracked @write. = { a <- 1 }\n')).toThrow(/is untracked, so it can only write untracked state/);
  });

  it('an untracked member in a foreign doc doesn\'t count', () => {
    expect(() => compileSource('use Svc\n@go = { Svc.write(1)...\n return 1 }\n',
      { remotes: [{ path: 'Svc', service: { public: { 'write.': [{ args: ['Integer'], writes: 'untracked' }] } } }] })).not.toThrow();
  });

  it('crosses actor borders in the generated doc', () => {
    const { interface: doc } = compileSource('untracked @log *Text = ""\nuntracked hidden *Text = ""\nuntracked @write. = (m Text) { hidden <- m }\n');
    expect(doc.service[':log'].public.$set).toEqual([{ args: ['Text'], writes: 'untracked' }]);
    expect(opIn(doc.service, 'write.')).toEqual([{ args: ['Text'], writes: 'untracked' }]);
  });

  it('is an error before anything but a declaration', () => {
    expect(() => compileSource('untracked 1\n')).toThrow(/must come before a declaration/);
  });
});
describe('chained calls', () => {
  // A class named with `!` writes while constructing: here it tells `Svc`.
  const script = `
    use Svc = "./svc" as {
      note. () => .
    }

    type Item(name: Text)

    C = *{
      acc *Integer = 0
      @inc! = (i Integer) { acc <- acc + i }
      @branch! = (c Boolean) {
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
      @twice! = (i Integer) {
        @inc!(i)
        @inc!(i)
      }
      @chainTwice! = (i Integer) { @inc!(i).inc!(i) }
      @chainTotal! = (i Integer) { return @inc!(i).total() }
    }

    W! = *{
      a *Integer = 0
      Svc.note...
      @add! = (i Integer) { a <- a + i }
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

    Base! = *{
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

    P = *{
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
  `;

  it('chains on a child held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onHeld', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('chains on a fresh construction', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onFresh', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a bang call binds the receiver', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bindsReceiver', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a write in a returning branch takes effect in a child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'branchInChild', from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a value-returning `!` call yields its value once bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boundValue', from: 'c' } },
      { output: { id: '1', re: ['x'], 'ty': ['Text'], to: 'c' } },
    );
  });

  it('an actor of a class named with `!` is annotated without the `!`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangClassAnnotated!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a subclass inherits from a class named with `!`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangSuper!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: [11], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a class named with `!` is constructed and chains on the new actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bangClass!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it.each([
    ['selfCallInChild', 4],
    ['selfChainInChild', 6],
    ['selfChainValueInChild', 4],
    ['selfCallInherited', 2],
  ])('self-calls in a child: %s', async (op, expected) => {
    await expectBehavior(script,
      { input: { id: '1', op, from: 'c' } },
      { output: { id: '1', re: [expected], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('self-calls stay on their own child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'childrenApart', from: 'c' } },
      { output: { id: '1', re: [2, 10], 'ty': ['Integer', 'Integer'], to: 'c' } },
    );
  });
});

describe('chained calls through a remote', () => {
  const source = `
    use Thing = "./thing" as *(a: Integer) -> {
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
      expects: [{ output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<./thing:1>'], 'ty': ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'go!', from: 'caller' } },
      { output: expect.objectContaining({ op: [[2], 'inc!'], to: './thing:1' }) },
      { input: { id: '2', re: ['#<./thing:9>'], 'ty': ['./thing'] } },
      { output: expect.objectContaining({ op: 'total', to: './thing:9' }) },
      { input: { id: '3', re: [{ value: 7 }] } },
      { output: expect.objectContaining({ id: '99', re: [{ value: 7 }], to: 'caller' }) },
    );
  });
});

describe('a public class named with `!`', () => {
  it('is constructed by that name in its own file', async () => {
    await expectBehavior(`
      use Svc = "./svc" as {
        note. () => .
      }

      @Pub! = *{
        Svc.note...
        @one = { return 5 }
      }

      @go! = {
        p = @Pub!()
        n Integer = p.one()
        return n
      }
    `,
      { input: { id: '1', op: 'go!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: [5], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('a type field\'s name matches its arrow — validation', () => {
  it('a writing field must be named with `!`', () => {
    expect(() => compileSource('type T(run: () => (Integer))\n@go = { return 1 }\n')).toThrow(/Field 'run' holds a writing function \('=>'\), so it must be named 'run!'/);
  });

  it('a read-only field takes no `!`', () => {
    expect(() => compileSource('type T(run!: () -> (Integer))\n@go = { return 1 }\n')).toThrow(/takes no '!' — name it 'run'/);
    expect(() => compileSource('type T(run!: () ~> (Integer))\n@go = { return 1 }\n')).toThrow(/takes no '!'/);
  });

  it('a value field takes no `!`', () => {
    expect(() => compileSource('type T(n!: Integer)\n@go = { return 1 }\n')).toThrow(/Field 'n!' is a value/);
  });

  it('a silent field is named with `.` alone', () => {
    expect(() => compileSource('type T(run!: () => .)\n@go = { return 1 }\n')).toThrow(/name it 'run\.', without '!'/);
  });

  it('reads the field\'s own arrow, not one inside its params', () => {
    expect(() => compileSource('type T(run: (f: () => ()) -> (Integer))\n@go = { return 1 }\n')).not.toThrow();
  });

  it('a writing field is called by its whole name', () => {
    expect(() => compileSource('type T(run!: () => (Integer))\n@go! = (t T) { return t.run() }\n')).toThrow(/Field 'run!' on 'T' writes — call it '.run!\(…\)'/);
  });

  it('calling a writing field is a write', () => {
    expect(() => compileSource('type T(run!: () => (Integer))\n@go = (t T) { return t.run!() }\n')).toThrow(/'@go' writes \(t\.run!\(…\)\)/);
    expect(() => compileSource('type T(run!: () => (Integer))\n@go! = (t T) { return t.run!() }\n')).not.toThrow();
  });
});