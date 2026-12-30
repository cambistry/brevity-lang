import { expectBehavior } from '../helpers.js';

// A reply of one call is that call's reply: the whole Tuple, whatever its arity, its named part
// and tags with it (notes/every-name-is-typed-2026-12-08.md). The same for an own function, a
// public one, a lambda local and a call on an instance, by `return` or as the function's value.
describe('a reply that forwards one call', () => {
  const script = `
    pair = () -> { return 1, 2 }
    named = () -> { return a: 1, b: 2 }
    mixed = () -> { return 1, x: "y" }
    vary = (x Integer) -> {
      if x > 0 { return x }
      return x, x
    }
    Box = () -> *{
      @pair = { return 1, 2 }
      @get = { return 2 }
      @add = (m Integer) -> { return m + 2 }
    }
    b = Box()
    @twice = { return 1, 2 }
    @returned = { return ...pair() }
    @valued = { ...pair() }
    @onInstance = { return ...b.pair() }
    @public = { return ...@twice() }
    @chained = { return ...@returned() }
    @local = {
      p = () -> { return 1, 2 }
      return ...p()
    }
    @named = { return ...named() }
    @mixed = { return ...mixed() }
    @one = { return ...vary(1) }
    @two = { return ...vary(-1) }
    @summed = {
      x Integer, y Integer = @valued()
      return x + y
    }
    @guarded = (n Integer) -> {
      if n == 0 { return ...pair() }
      return 0, 0
    }
    @branched = (n Integer) -> { ...if (n == 0) pair() else mixed() }
    @returnedIf = (n Integer) -> { return ...if (n == 0) pair() else mixed() }
    @returnedElseIf = (n Integer) -> { return ...if (n == 0) mixed() else if (n == 1) mixed() else pair() }
    @guardedIf = (n Integer) -> {
      if n > 5 { return ...if (n == 6) pair() else mixed() }
      return 0, 0
    }
    Fwd = () -> *{
      three = () -> { return 3, 4 }
      @fwd = { return ...three() }
    }
    k = Fwd()
    @inClass = { return ...k.fwd() }
    Counter = (n Integer) -> *{
      @get = () -> value: n
    }
    tp = (c Counter) -> { return ...c.get() }
    tv = (c Counter) -> { ...c.get() }
    tb = (c Counter) -> {
      :value Integer = c.get()
      return :value
    }
    @viaReturn = {
      :value Integer = tp(Counter(10))
      return :value
    }
    @viaValue = {
      :value Integer = tv(Counter(11))
      return :value
    }
    @viaBind = {
      :value Integer = tb(Counter(12))
      return :value
    }
    Sub = Counter ^ *{ @more = { 1 } }
    ti = (c Sub) -> { return ...c.get() }
    @inherited = {
      :value Integer = ti(Sub(13))
      return :value
    }
    tq = (bx Box) -> { return ...bx.pair() }
    @pairs = {
      x Integer, y Integer = tq(Box())
      return x + y
    }
    held *Counter = Counter(14)
    th = () -> { return ...held.get() }
    @cell = {
      :value Integer = th()
      return :value
    }
    @capturedParam = (n Integer) -> {
      p = () -> { return n }
      return p()
    }
    @capturedLocal = {
      n Text = "x"
      p = () -> { return n }
      return p()
    }
    @capturedTwo = (n Integer) -> {
      p = () -> { return n, n }
      return ...p()
    }
    @capturedUsed = (n Text) -> {
      p = () -> { return n }
      v Text = p()
      return r: p(), v: v
    }
    @localForwards = {
      p = () -> { return ...pair() }
      return ...p()
    }
    Cap = (n Integer) -> *{
      @get = {
        p = () -> { return n }
        return p()
      }
    }
    kc = Cap(3)
    @capturedInClass = { return kc.get() }
    @capturedTuple = (a Integer, b Text) -> {
      ...xs = a, b
      p = () -> xs[1]
      return p()
    }
    viaInstance = (c Cap) -> {
      p = () -> c.get()
      return p()
    }
    @capturedInstance = { return viaInstance(kc) }
    fwd = () -> { return ...pair() }
    fwdValue = () -> { ...pair() }
    @untypedFwd = {
      x, y = fwd()
      return x + y
    }
    @untypedFwdValue = {
      x, y = fwdValue()
      return x + y
    }
    @untypedPublic = {
      x, y = @returned()
      return x + y
    }
    Run = () -> *{
      @run = {
        p, q = pair()
        return p + q
      }
    }
    kr = Run()
    @inClassDestructure = { return kr.run() }
    @localOnInstance = {
      w = () -> { return ...b.pair() }
      return ...w()
    }
    @localOnInstanceBare = {
      w = () -> ...b.pair()
      return ...w()
    }
    @localOneOnInstance = {
      w = () -> { return b.get() }
      return ...w()
    }
    @mapRef = {
      f = (x Integer) -> b.add(x)
      ys List[Integer] = List.map([1, 2], &f)
      return ys
    }
    @reduceRef = {
      f = (a Integer, x Integer) -> b.add(a + x)
      t Integer = reduce 0, [1, 2], &f
      return t
    }
    KL = () -> *{
      kb = Box()
      @run = {
        w = () -> ...kb.pair()
        return ...w()
      }
    }
    kl = KL()
    @inClassLambda = { return ...kl.run() }
    @guardOnInstance = {
      n = 0
      w = () -> ...b.pair()
      if n == 0 { return ...w() }
      return 0, 0
    }
    @guardOnInstanceBraced = {
      n = 0
      w = () -> { return ...b.pair() }
      if n == 0 { return ...w() }
      return 0, 0
    }
    @guardOwn = {
      n = 0
      w = () -> { return ...pair() }
      if n == 0 { return ...w() }
      return 0, 0
    }
    @guardElseIf = {
      n = 1
      w = () -> ...b.pair()
      if n == 0 { return 0, 0 } else if n == 1 { return ...w() }
      return 9, 9
    }
    KG = () -> *{
      kb = Box()
      @run = {
        n = 0
        w = () -> ...kb.pair()
        if n == 0 { return ...w() }
        return 0, 0
      }
    }
    kg = KG()
    @guardInClass = { return ...kg.run() }
    guarded = () -> {
      n = 0
      w = () -> ...b.pair()
      if n == 0 { return ...w() }
      return 0, 0
    }
    @guardInFunction = { return ...guarded() }
    @lambdaTailIf = {
      n = 0
      w = () -> ...b.pair()
      ...if (n == 0) w() else pair()
    }
    @lambdaReturnIf = {
      n = 0
      w = () -> ...b.pair()
      return ...if (n == 0) w() else pair()
    }
    other = () -> { return 3, 4 }
    RetIf = () -> *{ @run = (n Integer) -> { return ...if (n == 0) pair() else other() } }
    retIf = RetIf()
    @ifForwarding = (n Integer) -> {
      fw = () -> { return ...other() }
      fp = () -> { return ...pair() }
      return ...if (n == 0) fp() else fw()
    }
    @ifOnInstance = (n Integer) -> {
      bx = Box()
      return ...if (n == 0) bx.pair() else bx.pair()
    }
    @ifLambda = (n Integer) -> {
      l = () -> { return 3, 4 }
      return ...if (n == 0) l() else l()
    }
    @ifInClass = (n Integer) -> {
      r Integer, s Integer = retIf.run(n)
      return r, s
    }
    KBoth = () -> *{ @both = { return ...pair() } }
    kBoth = KBoth()
    @methodDestructured = {
      x, y = kBoth.both()
      return x + y
    }
    @handlerLambdaDestructured = {
      g = () -> { return ...pair() }
      x, y = g()
      return x + y
    }
    recur = (n Integer) -> {
      if n == 0 { return ...pair() }
      return ...recur(n - 1)
    }
    @recursiveDestructured = {
      x, y = recur(2)
      return x + y
    }
    @ifLambdaDestructured = (n Integer) -> {
      l = (m Integer) -> { return ...if (m == 0) pair() else other() }
      x Integer, y Integer = l(n)
      return x + y
    }
    @tailIfLambdaDestructured = (n Integer) -> {
      l = (m Integer) -> ...if (m == 0) pair() else other()
      x Integer, y Integer = l(n)
      return x + y
    }
    both = (x Anything) -> { return x, k: x }
    same = (x Anything) -> { return x, x }
    keyed = (x Anything) -> { return a: x, b: x }
    @guardBoth = (a Anything) -> { if (a == 1) { return ...both(a) }; return 7 }
    @guardSame = (a Anything) -> { if (a == 1) { return ...same(a) }; return 7 }
    @guardKeyed = (a Anything) -> { if (a == 1) { return ...keyed(a) }; return 7 }
    @guardElse = (a Anything) -> {
      if (a == 1) {
        return 7
      } else {
        return ...both(a)
      }
    }
    @afterGuard = (a Anything) -> { if (a == 2) { return 7 }; return ...both(a) }
    @afterGuardSame = (a Anything) -> { if (a == 2) { return 7 }; return ...same(a) }
    @lambdaBoth = (a Anything) -> {
      l = (b Anything) -> { return ...both(b) }
      return ...l(a)
    }
    @lambdaGuard = (a Anything) -> {
      l = (b Anything) -> {
        if (b == 1) { return ...both("one") }
        return ...both(b)
      }
      return ...l(a)
    }
    @lambdaSame = (a Anything) -> {
      l = (b Anything) -> { return ...same(b) }
      return ...l(a)
    }
    @lambdaKeyed = (a Anything) -> {
      l = (b Anything) -> { return ...keyed(b) }
      return ...l(a)
    }
    Forwarder = () -> *{
      @f = (a Anything) -> {
        l = (b Anything) -> { return ...both(b) }
        return ...l(a)
      }
    }
    @lambdaInClass = (a Anything) -> {
      fw = Forwarder()
      return ...fw.f(a)
    }
    run = (f (Anything) -> (Anything, k: Anything), a Anything) -> { return ...f(a) }
    @runPlain = (a Anything) -> {
      return ...run((b Anything) -> { return ...both(b) }, a)
    }
    @runGuard = (a Anything) -> {
      return ...run((b Anything) -> {
        if (b == 1) { return ...both("one") }
        return ...both(b)
      }, a)
    }
    take = (v Anything) -> v
    st = (x Integer) -> { return x, k: x }
    runI = (f (Integer) -> (Integer, k: Integer), a Integer) -> { return ...f(a) }
    Pair = () -> *{ @p = (a Integer) -> { return a, k: a } }
    @inlineReturn = { return ...runI((b Integer) -> { return ...st(b) }, 3) }
    @inlineValue = { return ...runI((b Integer) -> ...st(b), 3) }
    @inlineBraced = { return ...runI((b Integer) -> { ...st(b) }, 3) }
    @instanceValue = {
      c = Pair()
      return ...runI((b Integer) -> ...c.p(b), 3)
    }
    @instanceBraced = {
      c = Pair()
      return ...runI((b Integer) -> { ...c.p(b) }, 3)
    }
    @boundValue = {
      l = (b Integer) -> ...st(b)
      return ...runI(&l, 3)
    }
    @boundReturn = {
      l = (b Integer) -> { return ...st(b) }
      return ...runI(&l, 3)
    }
    @boundInstance = {
      c = Pair()
      l = (b Integer) -> ...c.p(b)
      return ...runI(&l, 3)
    }
    runNamed = (f: (Integer) -> (Integer, k: Integer), a: Integer) -> { return ...f(a) }
    Runner = () -> *{ @run = (f (Integer) -> (Integer, k: Integer), a Integer) -> { return ...f(a) } }
    @boundNamed = {
      l = (b Integer) -> ...st(b)
      return ...runNamed(f: &l, a: 3)
    }
    @boundToInstance = {
      r = Runner()
      l = (b Integer) -> ...st(b)
      return ...r.run(&l, 3)
    }
    @boundToMap = {
      l = (b Integer) -> b + 1
      ys List[Integer] = List.map([1, 2], &l)
      return ys
    }
    @localParamBraced = {
      m = (g (Integer) -> (Integer, k: Integer)) -> { return ...g(3) }
      return ...m(&st)
    }
    @localParamValue = {
      m = (g (Integer) -> (Integer, k: Integer)) -> ...g(3)
      return ...m(&st)
    }
    @localParamBound = {
      l = (b Integer) -> ...st(b)
      m = (g (Integer) -> (Integer, k: Integer)) -> { return ...g(3) }
      return ...m(&l)
    }
    @localParamInline = {
      m = (g (Integer) -> (Integer, k: Integer)) -> { return ...g(3) }
      return ...m((b Integer) -> { return ...st(b) })
    }
    @localParamOne = {
      m = (g (Integer) -> (Integer)) -> {
        x Integer = g(3)
        return x + 1
      }
      return m((b Integer) -> { y Integer = b * 2; return y })
    }
    @heldAsAnything = {
      g = take((x Integer) -> ...st(x))
      h = g as (Integer) -> (Integer, k: Integer)
      return ...h(3)
    }
  `;

  it('two values, by return, as the value, on an instance, public, chained, a lambda local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returned', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'valued', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'onInstance', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'public', fr: 'c' } },
      { output: { id: '4', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: 'chained', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: 'local', fr: 'c' } },
      { output: { id: '6', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('named slots, a mixed reply, each path of a varying arity, and a caller destructuring it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: { a: 1, b: 2 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'mixed', fr: 'c' } },
      { output: { id: '2', re: [1, { x: 'y' }], ty: ['Integer', { x: 'Text' }], to: 'c' } },
      { input: { id: '3', op: 'one', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'two', fr: 'c' } },
      { output: { id: '4', re: [-1, -1], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: 'summed', fr: 'c' } },
      { output: { id: '5', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('from a guard, each branch of a tail if, and a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { branched: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { branched: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [1, { x: 'y' }], ty: ['Integer', { x: 'Text' }], to: 'c' } },
      { input: { id: '4', op: 'inClass', fr: 'c' } },
      { output: { id: '4', re: [3, 4], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a call of Anything-typed values forwarded from a guard, its else, and after it, tagged as it came', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guardBoth: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 1 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: { guardSame: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, 1], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { guardKeyed: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: { a: 1, b: 1 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: { guardElse: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '5', op: { afterGuard: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '5', re: ['x', { k: 'x' }], ty: ['Text', { k: 'Text' }], to: 'c' } },
      { input: { id: '6', op: { afterGuardSame: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: [3, 3], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '7', op: { afterGuard: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it("a lambda local forwarding a call of Anything-typed values: with no guard, past one, from one, in a class's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lambdaBoth: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: { lambdaGuard: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: { lambdaGuard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['one', { k: 'one' }], ty: ['Text', { k: 'Text' }], to: 'c' } },
      { input: { id: '4', op: { lambdaSame: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [3, 3], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: { lambdaKeyed: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: { a: 3, b: 3 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
      { input: { id: '6', op: { lambdaInClass: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '6', re: ['x', { k: 'x' }], ty: ['Text', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a function param's call forwarded whole, given a lambda forwarding a call: with no guard, and from one", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { runPlain: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: { runGuard: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: { runGuard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['one', { k: 'one' }], ty: ['Text', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a lambda forwarding a call's several values by '...', given to a function param: as its value, braced, by return; inline and bound; an own call and an instance's; held as Anything; named, to an instance, to a local lambda; given to a map, one value each", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inlineReturn', fr: 'c' } },
      { output: { id: '1', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: 'inlineValue', fr: 'c' } },
      { output: { id: '2', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: 'inlineBraced', fr: 'c' } },
      { output: { id: '3', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: 'instanceValue', fr: 'c' } },
      { output: { id: '4', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '5', op: 'instanceBraced', fr: 'c' } },
      { output: { id: '5', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '6', op: 'boundValue', fr: 'c' } },
      { output: { id: '6', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '7', op: 'boundReturn', fr: 'c' } },
      { output: { id: '7', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '8', op: 'boundInstance', fr: 'c' } },
      { output: { id: '8', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '9', op: 'heldAsAnything', fr: 'c' } },
      { output: { id: '9', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '10', op: 'boundNamed', fr: 'c' } },
      { output: { id: '10', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '11', op: 'boundToInstance', fr: 'c' } },
      { output: { id: '11', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '12', op: 'localParamBraced', fr: 'c' } },
      { output: { id: '12', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '13', op: 'localParamValue', fr: 'c' } },
      { output: { id: '13', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '14', op: 'localParamBound', fr: 'c' } },
      { output: { id: '14', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '16', op: 'localParamInline', fr: 'c' } },
      { output: { id: '16', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '17', op: 'localParamOne', fr: 'c' } },
      { output: { id: '17', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '15', op: 'boundToMap', fr: 'c' } },
      { output: { id: '15', re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a returned if: each branch\'s reply whole, in an else if, from a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { returnedIf: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { returnedIf: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, { x: 'y' }], ty: ['Integer', { x: 'Text' }], to: 'c' } },
      { input: { id: '3', op: { returnedElseIf: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [1, { x: 'y' }], ty: ['Integer', { x: 'Text' }], to: 'c' } },
      { input: { id: '4', op: { returnedElseIf: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: { guardedIf: 6 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: { guardedIf: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: [0, 0], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a returned if of calls of several values: lambdas forwarding, on an instance, a lambda local, in a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ifForwarding: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { ifForwarding: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [3, 4], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { ifOnInstance: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: { ifLambda: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [3, 4], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: { ifInClass: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: { ifInClass: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: [3, 4], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a forwarded reply destructured: a method\'s, a handler lambda\'s, a recursive function\'s, a lambda local\'s returned if and tail if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'methodDestructured', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'handlerLambdaDestructured', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'recursiveDestructured', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { ifLambdaDestructured: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { ifLambdaDestructured: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { tailIfLambdaDestructured: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { tailIfLambdaDestructured: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('an instance\'s reply a function forwards, destructured by its caller: by return, as the value, bound, inherited, positional, from a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaReturn', fr: 'c' } },
      { output: { id: '1', re: { value: 10 }, ty: { value: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'viaValue', fr: 'c' } },
      { output: { id: '2', re: { value: 11 }, ty: { value: 'Integer' }, to: 'c' } },
      { input: { id: '3', op: 'viaBind', fr: 'c' } },
      { output: { id: '3', re: { value: 12 }, ty: { value: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: 'inherited', fr: 'c' } },
      { output: { id: '4', re: { value: 13 }, ty: { value: 'Integer' }, to: 'c' } },
      { input: { id: '5', op: 'pairs', fr: 'c' } },
      { output: { id: '5', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'cell', fr: 'c' } },
      { output: { id: '6', re: { value: 14 }, ty: { value: 'Integer' }, to: 'c' } },
    );
  });

  it('a lambda local replying what it captures: a param, a local, two values, in a class, bound, named; and forwarding a call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { capturedParam: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'capturedLocal', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { capturedTwo: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [5, 5], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'capturedInClass', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'localForwards', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: { capturedUsed: 't' }, ty: 'Text', fr: 'c' } },
      { output: { id: '6', re: { r: 't', v: 't' }, ty: { r: 'Text', v: 'Text' }, to: 'c' } },
    );
  });

  it('a lambda local capturing a held tuple, and a param holding an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { capturedTuple: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'capturedInstance', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('an untyped destructure takes its slots\' types: of a function forwarding a call, by return or as its value, public; in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedFwd', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'untypedFwdValue', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'untypedPublic', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'inClassDestructure', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda local replying a call on an instance: two values, braced and not; one value; in a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localOnInstance', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'localOnInstanceBare', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'localOneOnInstance', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'inClassLambda', fr: 'c' } },
      { output: { id: '4', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a lambda local\'s forwarded reply from a guard (bare, braced, an own call, in an else if, a class\'s function, a function) and an if\'s branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'guardOnInstance', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'guardOnInstanceBraced', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'guardOwn', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'guardElseIf', fr: 'c' } },
      { output: { id: '4', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: 'guardInClass', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '6', op: 'guardInFunction', fr: 'c' } },
      { output: { id: '6', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '7', op: 'lambdaTailIf', fr: 'c' } },
      { output: { id: '7', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '8', op: 'lambdaReturnIf', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a lambda given by name to a map or a reduce gives one value for each element', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapRef', fr: 'c' } },
      { output: { id: '1', re: [3, 4], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'reduceRef', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a declared reply that forwards one call', () => {
  const script = `
    pair = () -> { return 1, 2 }
    named = () -> { return a: 1, b: 2 }
    dpair = () : (Integer, Integer) -> { return ...pair() }
    dnamed = () : (a: Integer, b: Integer) -> ...named()
    @declared = { return ...dpair() }
    @declaredNamed = { return ...dnamed() }
    @declaredGuard = (n Integer) : (Integer, Integer) -> {
      if n == 0 { return ...pair() }
      return 0, 0
    }
    Dk = () -> *{
      @fwd = () : (Integer, Integer) -> { return ...pair() }
    }
    dk = Dk()
    @declaredInClass = { return ...dk.fwd() }
  `;

  it("a declared reply forwarding a call's: by return, as the value, named, from a guard, a class's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'declared', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'declaredNamed', fr: 'c' } },
      { output: { id: '2', re: { a: 1, b: 2 }, ty: { a: 'Integer', b: 'Integer' }, to: 'c' } },
      { input: { id: '3', op: { declaredGuard: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: { declaredGuard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [0, 0], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '5', op: 'declaredInClass', fr: 'c' } },
      { output: { id: '5', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
});
