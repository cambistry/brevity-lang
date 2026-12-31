import { expectBehavior } from '../helpers.js';

// The cases bugs turned up that need a guard, a write before the read, several handlers, or a
// particular place (__tests__/front/types/reply_shapes.js PROGRAMS, whose front test checks each
// one's reply): each probe's reply, its `ty` as the tree tags it, rendered on each target
// (notes/reply-shape-matrix-in-two-stages-2026-12-28.md, stage 2). A probe that writes first calls
// the writer as a statement, so it is a writer.
describe('a reply after a guard or a write', () => {
  const script = `
    term Q(Integer, n: Integer)
    @Box = () -> *{ @who = { return "public" } }
    @guarded = (b @Box | null) -> {
      if b == null { return "none" }
      return b.who()
    }
    @givenInstance = { return @guarded(@Box()) }
    @givenNull = { return @guarded(null) }
    @mapInIf = (n Integer) -> {
      w = (x Integer) -> x + 1
      if n == 0 {
        ys List[Integer] = List.map([1, 2], &w)
        return ys
      }
      return [0]
    }
    @mapOfNamedLambda = { return @mapInIf(0) }
    Maker = () -> *{
      mq = () -> q: Q(2, n: 3)
      @guard = (b Boolean) -> {
        if b { return ...mq() }
        return q: Q(0, n: 0)
      }
    }
    m = Maker()
    @namedTermForwarded = { ...m.guard(true) }
    Counter = (n Integer) -> *{
      @get = () -> { return n }
    }
    cur *Counter | null = null
    @setCur! = {
      *cur <- Counter(8)
      return 1
    }
    @cellGuarded = {
      if (cur == null) { return 0 }
      return cur.get()
    }
    @cellGuardedAfterSet! = {
      @setCur!()
      if (cur == null) { return 0 }
      return cur.get()
    }
    @localGuarded = {
      c = cur
      if (c == null) { return 0 }
      return ...c.get()
    }
    @localGuardedAfterSet! = {
      @setCur!()
      c = cur
      if (c == null) { return 0 }
      return ...c.get()
    }
    two = () -> (1, 2)
    @fact = (n Integer) -> {
      f = (k Integer) : Integer -> {
        a, b = two()
        return if (k <= 1) b else k * f(k - 1)
      }
      r Integer = f(n)
      return r
    }
    @captures = (n Integer) -> {
      low Integer = 3
      f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
      r Integer = f(n)
      return r
    }
    @xs = (n Integer) -> {
      f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
      r Text = f(n)
      return r
    }
  `;

  it('a call on a nullable actor after a guard, given an instance and given null: ty Text, from the literal and who()', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'givenInstance', fr: 'c' } },
      { output: { id: '1', re: 'public', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'givenNull', fr: 'c' } },
      { output: { id: '2', re: 'none', ty: 'Text', to: 'c' } },
    );
  });

  it('a map of a named lambda inside an if: ty the declared List[Integer], by position', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapOfNamedLambda', fr: 'c' } },
      { output: { id: '1', re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it("a named term reply forwarded from an instance's guard", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedTermForwarded', fr: 'c' } },
      { output: { id: '1', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
    );
  });

  it('a recursive local function destructuring, and one capturing, beside another of its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fact: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 48, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { captures: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 72, ty: 'Integer', to: 'c' } },
    );
  });

  it("a recursive local function's Text if of a literal beside its call's concat", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { xs: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'xxx', ty: 'Text', to: 'c' } },
    );
  });

  it("a guarded call on a nullable cell's instance, before the set and after", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cellGuarded', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'cellGuardedAfterSet!', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('a guarded call on a local bound from a nullable cell, before the set and after', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localGuarded', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'localGuardedAfterSet!', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a reply of a call through a cell, a class or anything', () => {
  const script = `
    pair = () -> { return 1, 2 }
    Box = (start Integer, @label: Text = "y") -> *{
      @n *Integer = start
      @get = { return 2 }
    }
    b = Box(0)
    Run = () -> *{
      @run = {
        a Integer, b Integer = pair()
        return a + b
      }
    }
    rn = Run()
    @destructuredBesideFileBinding = { return rn.run() }
    @bare = (an Anything) -> { return an }
    @throughAnything = {
      bx = Box(0)
      w = @bare(bx)
      return (w as Box).get()
    }
    h *() -> (Integer) = () -> 0
    @keep! = (n Integer) -> { h <- () -> n + 3 }
    @signatureCellAfterWrite! = {
      @keep!(10)
      return h()
    }
    term H(fn: () -> (Integer))
    hl *H = H(fn: () -> 0)
    @keepField! = (n Integer) -> { hl <- H(fn: () -> n + 3) }
    @lambdaFieldAfterWrite! = {
      @keepField!(10)
      return hl.fn()
    }
    KParam = (b Box) -> *{
      @f = { return b.n }
    }
    kp = KParam(Box(2))
    @cellThroughConstructorParam = { return kp.f() }
    KLocal = () -> *{
      kb = Box(2)
      @f = {
        g = () -> { return kb.n }
        return g()
      }
    }
    kl = KLocal()
    @cellInClassLambda = { return kl.f() }
  `;

  it("a class function's destructured name beside a file binding of it: a + b of pair()'s 1, 2", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructuredBesideFileBinding', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call on an actor replied through anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'throughAnything', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it("a call of a cell typed as a function's signature, and of a term's capturing lambda field in a cell, after a write", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'signatureCellAfterWrite!', fr: 'c' } },
      { output: { id: '1', re: 13, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'lambdaFieldAfterWrite!', fr: 'c' } },
      { output: { id: '2', re: 13, ty: 'Integer', to: 'c' } },
    );
  });

  it("an instance's cell read through a class's constructor param, and in a class's lambda local", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cellThroughConstructorParam', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'cellInClassLambda', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
