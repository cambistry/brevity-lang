import { compileSource, expectBehavior } from '../helpers.js';

// `super` in a constructor builds the base (notes/super-2026-11-19.md): the parent's
// constructor runs at the `super` line, with the args `super` passes. A subclass with
// a constructor of its own takes its own params only.
//
//   super(args)   the parent's constructor with these args
//   super         the constructor's own args, as received
//   super()       none: the parent's defaults
//   super[A](…)   one of several parents (`super[@A]` for a public one)

const constructors = String.raw`
  @T = (n Integer = 7) -> *{
    seen Integer = n
    @seen = { return seen }
  }
  @Same = @T ^ (n Integer) -> *{ super(n) }
  @Doubled = @T ^ (label Text, n Integer) -> *{
    super(n * 2)
    @label = { return label }
    @own = { return n }
  }
  @Bare = @T ^ (n Integer) -> *{ super }
  @Defaulted = @T ^ (n Integer) -> *{ super() }

  @N = (a: Integer, b: Integer = 100) -> *{
    @sum = { return a + b }
  }
  @NamedBare = @N ^ (a: Integer, b: Integer) -> *{ super }
  @NamedSome = @N ^ (a: Integer) -> *{ super(a: a + 1) }

  @O = () -> *{
    got Integer = probe()
    probe = () -> 0
    @got = { return got }
  }
  @Ordered = @O ^ (k Integer) -> *{
    marker Integer = k
    super()
    after Integer = got + 1
    probe = () -> marker
    @after = { return after }
  }

  @A = (x Integer) -> *{ @x = { return x } }
  @B = (y Integer) -> *{ @y = { return y } }
  @AB = @A ^ @B ^ (n Integer) -> *{
    super[@A](n)
    super[@B](n * 10)
  }

  \ On the branches of an if
  @IT = (n Integer) -> *{
    seen *Integer = n
    @n = () -> n
  }
  @IU = @IT ^ (k Integer) -> *{
    x Integer = if k > 0 {
      super(k * 10)
      seen + 1
    } else {
      super(0)
      2
    }
    @x = () -> x
  }
  @IV = @IT ^ (k Integer) -> *{
    y *Integer = 0
    if k > 0 {
      super(k)
      y <- seen * 2
    } else {
      super(5)
    }
    @y = () -> y
  }

  @Base = () -> *{
    h = (n Integer) -> n + 1
    @useH = (n Integer) -> { x Integer = h(n); return x }
    @a = (x Integer) -> x * 2
    @c = (x Integer) -> { y Integer = h(x); return y }
    @d = (x Integer = 3) -> x
    @e = (x Integer = 3) -> x
    @nm = (k: Integer) -> k
    @o = (x Integer) -> 1
    @o << (x Text) -> 2
    @lam = (x Integer) -> x + 7
  }
  @U = @Base ^ *{
    h = (n Integer) -> super * 10
    @a = (x Integer) -> { y Integer = super(x + 1); return y }
    @c = (x Integer) -> { y Integer = super(x) + 1000; return y }
    @d = (x Integer = 3) -> { y Integer = super() + 100; return y }
    @e = (x Integer = 3) -> { y Integer = super + 100; return y }
    @nm = (k: Integer) -> { y Integer = super + 1; return y }
    @o = (x Integer) -> { y Integer = super("t") + 10; return y }
    @lam = (x Integer) -> {
      f = () -> super
      y Integer = f()
      return y
    }
  }
  @V = @U ^ *{
    h = (n Integer) -> super + 3
  }

  \ A constructor that never calls super
  @NT = (n Integer) -> *{
    k Integer = 10 / n
    @total *Integer = 0
    @get = { return k }
    @add = (x Integer) -> x + k
  } ^ {
    prot *Integer = 2
  }
  @NU = @NT ^ (m Integer) -> *{
    @total *Integer = m
    @get = { return m }
    @add = (x Integer) -> { y Integer = x + m; return y }
    @fromBlock = { x Integer = @NT::prot + m; return x }
  }
  take = (t @NT) -> { x Integer = t.get(); return x }
  @viaParent = { u = @NU(4); x Integer = take(u); return x }

  \ << on an inherited name
  @LT = () -> *{
    @o = (x Integer) -> x + 1
    h = (n Integer) -> n * 10
    @useH = (n Integer) -> { x Integer = h(n); return x }
    @useHt = (t Text) -> { x Integer = h(t); return x }
  }
  @LU = @LT ^ *{
    @o << (t Text) -> 2
    @o << (b Boolean) -> { y Integer = super(5) + 100; return y }
    h << (t Text) -> 7
  }
`;

describe('super — in a constructor', () => {
  it('passes an arg as is', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 3 }, ty: 'Integer', to: ':Same', fr: 'c' } },
      { output: { id: '1', re: '#<:Same:1>', ty: ':Same', to: 'c', fr: ':Same' } },
      { input: { id: '2', op: 'seen', to: ':Same:1', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':Same:1' } },
    );
  });

  it("passes an amended arg; the parent's param and the subclass's are apart", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: ['hi', 3] }, ty: ['Text', 'Integer'], to: ':Doubled', fr: 'c' } },
      { output: { id: '1', re: '#<:Doubled:1>', ty: ':Doubled', to: 'c', fr: ':Doubled' } },
      { input: { id: '2', op: 'seen', to: ':Doubled:1', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c', fr: ':Doubled:1' } },
      { input: { id: '3', op: 'own', to: ':Doubled:1', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c', fr: ':Doubled:1' } },
      { input: { id: '4', op: 'label', to: ':Doubled:1', fr: 'c' } },
      { output: { id: '4', re: 'hi', ty: 'Text', to: 'c', fr: ':Doubled:1' } },
    );
  });

  it('bare super passes the args as received; super() passes none', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':Bare', fr: 'c' } },
      { output: { id: '1', re: '#<:Bare:1>', ty: ':Bare', to: 'c', fr: ':Bare' } },
      { input: { id: '2', op: 'seen', to: ':Bare:1', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c', fr: ':Bare:1' } },
      { input: { id: '3', op: { $new: 4 }, ty: 'Integer', to: ':Defaulted', fr: 'c' } },
      { output: { id: '3', re: '#<:Defaulted:1>', ty: ':Defaulted', to: 'c', fr: ':Defaulted' } },
      { input: { id: '4', op: 'seen', to: ':Defaulted:1', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c', fr: ':Defaulted:1' } },
    );
  });

  it('named args: bare super passes them by name; a left-out one takes its default', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: { a: 1, b: 2 } }, ty: { a: 'Integer', b: 'Integer' }, to: ':NamedBare', fr: 'c' } },
      { output: { id: '1', re: '#<:NamedBare:1>', ty: ':NamedBare', to: 'c', fr: ':NamedBare' } },
      { input: { id: '2', op: 'sum', to: ':NamedBare:1', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':NamedBare:1' } },
      { input: { id: '3', op: { $new: { a: 1 } }, ty: { a: 'Integer' }, to: ':NamedSome', fr: 'c' } },
      { output: { id: '3', re: '#<:NamedSome:1>', ty: ':NamedSome', to: 'c', fr: ':NamedSome' } },
      { input: { id: '4', op: 'sum', to: ':NamedSome:1', fr: 'c' } },
      { output: { id: '4', re: 102, ty: 'Integer', to: 'c', fr: ':NamedSome:1' } },
    );
  });

  it("the parent's body runs at the super line", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 5 }, ty: 'Integer', to: ':Ordered', fr: 'c' } },
      { output: { id: '1', re: '#<:Ordered:1>', ty: ':Ordered', to: 'c', fr: ':Ordered' } },
      { input: { id: '2', op: 'got', to: ':Ordered:1', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c', fr: ':Ordered:1' } },
      { input: { id: '3', op: 'after', to: ':Ordered:1', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c', fr: ':Ordered:1' } },
    );
  });

  it('each of two parents is built with its own super[P]', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 2 }, ty: 'Integer', to: ':AB', fr: 'c' } },
      { output: { id: '1', re: '#<:AB:1>', ty: ':AB', to: 'c', fr: ':AB' } },
      { input: { id: '2', op: 'x', to: ':AB:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':AB:1' } },
      { input: { id: '3', op: 'y', to: ':AB:1', fr: 'c' } },
      { output: { id: '3', re: 20, ty: 'Integer', to: 'c', fr: ':AB:1' } },
    );
  });
});

// `super` on each branch of an `if`, a statement or an expression: the base is
// built on the branch taken, at the call, so what follows it there reads the base.
describe('super — in a constructor, on the branches of an if', () => {
  it('as a statement: the branch taken builds the base, and reads it after', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':IV', fr: 'c' } },
      { output: { id: '1', re: '#<:IV:1>', ty: ':IV', to: 'c', fr: ':IV' } },
      { input: { id: '2', op: 'n', to: ':IV:1', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c', fr: ':IV:1' } },
      { input: { id: '3', op: 'y', to: ':IV:1', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c', fr: ':IV:1' } },
      { input: { id: '4', op: { $new: 0 }, ty: 'Integer', to: ':IV', fr: 'c' } },
      { output: { id: '4', re: '#<:IV:2>', ty: ':IV', to: 'c', fr: ':IV' } },
      { input: { id: '5', op: 'n', to: ':IV:2', fr: 'c' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 'c', fr: ':IV:2' } },
      { input: { id: '6', op: 'y', to: ':IV:2', fr: 'c' } },
      { output: { id: '6', re: 0, ty: 'Integer', to: 'c', fr: ':IV:2' } },
    );
  });

  it('in an expression: the branch taken builds the base, and its value reads it', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 3 }, ty: 'Integer', to: ':IU', fr: 'c' } },
      { output: { id: '1', re: '#<:IU:1>', ty: ':IU', to: 'c', fr: ':IU' } },
      { input: { id: '2', op: 'n', to: ':IU:1', fr: 'c' } },
      { output: { id: '2', re: 30, ty: 'Integer', to: 'c', fr: ':IU:1' } },
      { input: { id: '3', op: 'x', to: ':IU:1', fr: 'c' } },
      { output: { id: '3', re: 31, ty: 'Integer', to: 'c', fr: ':IU:1' } },
      { input: { id: '4', op: { $new: -1 }, ty: 'Integer', to: ':IU', fr: 'c' } },
      { output: { id: '4', re: '#<:IU:2>', ty: ':IU', to: 'c', fr: ':IU' } },
      { input: { id: '5', op: 'n', to: ':IU:2', fr: 'c' } },
      { output: { id: '5', re: 0, ty: 'Integer', to: 'c', fr: ':IU:2' } },
      { input: { id: '6', op: 'x', to: ':IU:2', fr: 'c' } },
      { output: { id: '6', re: 2, ty: 'Integer', to: 'c', fr: ':IU:2' } },
    );
  });
});

describe('super — in a constructor — compile errors', () => {
  it('one of two parents never built, with no interface to define, is no base for it', () => {
    expect(() => compileSource(`
      A = () -> *{}
      B = () -> *{}
      C = A ^ B ^ (n Integer) -> *{
        super[A]()
      }
      @go = () -> 1
    `)).not.toThrow();
  });
});

describe('super — in a function', () => {
  it('protected, bare: the parent layer\'s h with the args as received, late-bound', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { useH: 4 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 50, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('public, with args', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { a: 4 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 10, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("the parent's function, run through super, uses the subclass's overrides", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { c: 1 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 1020, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('super() passes none, so the parent takes its default; bare super passes the args', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { d: 5 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 103, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '3', op: { e: 5 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '3', re: 105, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '4', op: { nm: { k: 1 } }, ty: { k: 'Integer' }, to: ':U:1', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("dispatches over the parent's clauses", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { o: 1 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 12, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("in a lambda, super is the enclosing function's", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { lam: 1 }, ty: 'Integer', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("two levels: each layer's super is its own parent's", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':V', fr: 'c' } },
      { output: { id: '1', re: '#<:V:1>', ty: ':V', to: 'c', fr: ':V' } },
      { input: { id: '2', op: { useH: 4 }, ty: 'Integer', to: ':V:1', fr: 'c' } },
      { output: { id: '2', re: 53, ty: 'Integer', to: 'c', fr: ':V:1' } },
    );
  });
});

describe('super — in a function — compile errors', () => {
  it('super[A](…) picks a direct parent, and only a direct one', () => {
    expect(() => compileSource(`
      A = () -> *{ @f = () -> 1 }
      B = () -> *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = { x Integer = super[A]() + super[B](); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
  });
});

// A constructor that never calls `super` builds no base: the parent's state isn't
// there and its constructor doesn't run. It's legal only when the subclass defines
// the parent's whole public interface, by name and arity.
describe('super — never called: no base', () => {
  it("builds with none of the parent's state, and doesn't run its constructor", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':NU', fr: 'c' } },
      { output: { id: '1', re: '#<:NU:1>', ty: ':NU', to: 'c', fr: ':NU' } },
      { input: { id: '2', op: 'get', to: ':NU:1', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c', fr: ':NU:1' } },
      { input: { id: '3', op: { add: 1 }, ty: 'Integer', to: ':NU:1', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c', fr: ':NU:1' } },
    );
  });

  it("reaches the parent's class block", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':NU', fr: 'c' } },
      { output: { id: '1', re: '#<:NU:1>', ty: ':NU', to: 'c', fr: ':NU' } },
      { input: { id: '2', op: 'fromBlock', to: ':NU:1', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c', fr: ':NU:1' } },
    );
  });

  it('is still accepted where the parent is expected', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: 'viaParent', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('super — never called: no base — compile errors', () => {
  it('the whole public interface, defined, compiles', () => {
    expect(() => compileSource(`
      T = (n Integer) -> *{
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ (m Integer) -> *{
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it('per parent, when there are several', () => {
    expect(() => compileSource(`
      A = () -> *{ @a = () -> 1 }
      B = () -> *{ @b = () -> 2 }
      C = A ^ B ^ (n Integer) -> *{
        super[A]()
        @b = () -> 3
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it("a protected name of the parent's that the subclass doesn't define", () => {
    expect(() => compileSource(`
      T = (n Integer) -> *{
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ (m Integer) -> *{
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        h = () -> 9
        @p = { x Integer = h(); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
  });
});

// `super` in a class block: the parent block's same function, run for the extending
// block, late-bound. A class block that extends another always has a base.
const blocks = String.raw`
  A = () -> *{} ^ {
    count *Integer = 10
    shared *Integer = 5
    @f = { return 1 }
    h = (n Integer) -> n + count
    @useH = (n Integer) -> { x Integer = h(n); return x }
    @readShared = { return shared }
  }
  B = A ^ {
    count *Integer = 20
    @f = { x Integer = super + 1; return x }
    h = (n Integer) -> { x Integer = super * 10; return x }
    @parentCount = { x Integer = base::count; return x }
  }
  C = B ^ {
    @f = { x Integer = super + 100; return x }
  }
  @publicSuper = { x Integer = B.f(); return x }
  @protectedSuper = { x Integer = B.useH(1); return x }
  @parentCount = { x Integer = B.parentCount(); return x }
  @twoLevels = { x Integer = C.f(); return x }

  \ class::base
  @G = () -> *{
    @kind = () -> 1
  } ^ {
    h = () -> 1
    @f = () -> 2
  }
  @T = @G ^ *{
    @kind = () -> 2
    @who = { x Integer = class::base::h(); return x }
    @whoPub = { x Integer = class::base.f(); return x }
    @make = { p = class::base(); x Integer = p.kind(); return x }
  } ^ {
    h = () -> 10
    @f = () -> 20
  }
  @U = @T ^ *{}
  @N = @T ^ (m Integer) -> *{
    @kind = () -> 3
    @who = { x Integer = class::base::h() + m; return x }
    @whoPub = () -> 0
    @make = () -> 0
  }

  \ class::base — a write
  @WG = () -> *{} ^ {
    count *Integer = 3
  }
  @WT = @WG ^ *{
    @resetBase! = { class::base::count <- 0 }
    @counts = {
      b Integer = class::base::count
      o Integer = class::count
      return base: b, own: o
    }
  } ^ { }

  \ class::base — a cell the class block redeclares
  RG = () -> *{} ^ {
    count *Integer = 3
    @pub *Integer = 30
    @shared *Integer = 8
  }
  @RT = RG ^ *{
    @resetBase! = { class::base::count <- 0 }
    @setG! = { RG::count <- 7 }
    @setPub! = { class::base.pub <- 31 }
    @setShared! = { class.shared <- 9 }
    @counts = {
      b Integer = class::base::count
      g Integer = RG::count
      o Integer = class::count
      p Integer = class::base.pub
      q Integer = class.pub
      s Integer = class.shared
      return base: b, g: g, own: o, pub: p, ownPub: q, shared: s
    }
  } ^ {
    count *Integer = 5
    @pub *Integer = 50
  }
`;

describe('super — in a class block', () => {
  it('public: the parent block\'s @f', async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'publicSuper', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it("protected, bare: the parent block's h, which reads the cell the block redeclares", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'protectedSuper', fr: 'c' } },
      { output: { id: '1', re: 210, ty: 'Integer', to: 'c' } },
    );
  });

  it("base:: reads the parent block's own cell", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'parentCount', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });

  it("two levels: each block's super is its own parent block's", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'twoLevels', fr: 'c' } },
      { output: { id: '1', re: 102, ty: 'Integer', to: 'c' } },
    );
  });
});

// `class::base` is the running class's parent: in `T`'s code running for a `U`, it's
// `T`. `class::base::h` is the parent's class-block `h`, `class::base.f` its public
// `@f`, `class::base(…)` a new actor of the parent class.
describe('class::base', () => {
  it("is the running class's parent: G for a T, T for a U running T's code", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':T', fr: 'c' } },
      { output: { id: '1', re: '#<:T:1>', ty: ':T', to: 'c', fr: ':T' } },
      { input: { id: '2', op: 'who', to: ':T:1', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c', fr: ':T:1' } },
      { input: { id: '3', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '3', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '4', op: 'who', to: ':U:1', fr: 'c' } },
      { output: { id: '4', re: 10, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("class::base.f is the parent's public class-block @f", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':T', fr: 'c' } },
      { output: { id: '1', re: '#<:T:1>', ty: ':T', to: 'c', fr: ':T' } },
      { input: { id: '2', op: 'whoPub', to: ':T:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':T:1' } },
      { input: { id: '3', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '3', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '4', op: 'whoPub', to: ':U:1', fr: 'c' } },
      { output: { id: '4', re: 20, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('class::base(…) builds a separate actor of the parent class', async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: 'make', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it("a subclass with no base reaches its parent's class block", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: { $new: 5 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'who', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 15, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });
});

// `class::base::x <- v` writes the parent's class-block cell, read back through
// the class, which inherits it.
describe('class::base — a write', () => {
  it("writes the parent block's cell", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':WT', fr: 'c' } },
      { output: { id: '1', re: '#<:WT:1>', ty: ':WT', to: 'c', fr: ':WT' } },
      { input: { id: '2', op: 'counts', to: ':WT:1', fr: 'c' } },
      { output: { id: '2', re: { base: 3, own: 3 }, ty: { base: 'Integer', own: 'Integer' }, to: 'c', fr: ':WT:1' } },
      { input: { id: '3', op: 'resetBase!', to: ':WT:1', fr: 'c' } },
      { output: { id: '3', re: '#<:WT:1>', ty: ':WT', to: 'c', fr: ':WT:1' } },
      { input: { id: '4', op: 'counts', to: ':WT:1', fr: 'c' } },
      { output: { id: '4', re: { base: 0, own: 0 }, ty: { base: 'Integer', own: 'Integer' }, to: 'c', fr: ':WT:1' } },
    );
  });
});

// Where the class's own block redeclares the cell, `class::base::count` and
// `RG::count` still name the parent block's: the actor asks its own block, which
// reaches it as its own `base::count` does. `class::count` is the block's own. A
// cell the block doesn't redeclare (`shared`) is the parent's one cell.
describe('class::base — a cell the class block redeclares', () => {
  it("reads the parent block's cell, and the block's own is unchanged", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':RT', fr: 'c' } },
      { output: { id: '1', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT' } },
      { input: { id: '2', op: 'counts', to: ':RT:1', fr: 'c' } },
      { output: { id: '2', re: { base: 3, g: 3, own: 5, pub: 30, ownPub: 50, shared: 8 }, ty: { base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }, to: 'c', fr: ':RT:1' } },
    );
  });

  it("writes the parent block's cell, by class::base and by the parent's name", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: '$new', to: ':RT', fr: 'c' } },
      { output: { id: '1', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT' } },
      { input: { id: '2', op: 'resetBase!', to: ':RT:1', fr: 'c' } },
      { output: { id: '2', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT:1' } },
      { input: { id: '3', op: 'counts', to: ':RT:1', fr: 'c' } },
      { output: { id: '3', re: { base: 0, g: 0, own: 5, pub: 30, ownPub: 50, shared: 8 }, ty: { base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }, to: 'c', fr: ':RT:1' } },
      { input: { id: '4', op: 'setG!', to: ':RT:1', fr: 'c' } },
      { output: { id: '4', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT:1' } },
      { input: { id: '5', op: 'setPub!', to: ':RT:1', fr: 'c' } },
      { output: { id: '5', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT:1' } },
      { input: { id: '6', op: 'setShared!', to: ':RT:1', fr: 'c' } },
      { output: { id: '6', re: '#<:RT:1>', ty: ':RT', to: 'c', fr: ':RT:1' } },
      { input: { id: '7', op: 'counts', to: ':RT:1', fr: 'c' } },
      { output: { id: '7', re: { base: 7, g: 7, own: 5, pub: 31, ownPub: 50, shared: 9 }, ty: { base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }, to: 'c', fr: ':RT:1' } },
    );
  });
});

// `f << clause` on a name the class inherits adds to the inherited overload: the
// parent's clauses first (the earlier wins), then the class's. A `super` in an added
// clause dispatches over the parent's clauses only. A protected name works the same,
// and the parent's own code calling it sees the added clause.
describe('<< on an inherited name', () => {
  it("the parent's clause answers its own profile", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':LU', fr: 'c' } },
      { output: { id: '1', re: '#<:LU:1>', ty: ':LU', to: 'c', fr: ':LU' } },
      { input: { id: '2', op: { o: 4 }, ty: 'Integer', to: ':LU:1', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c', fr: ':LU:1' } },
    );
  });

  it('an added clause answers its profile; super in it is the parent\'s', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':LU', fr: 'c' } },
      { output: { id: '1', re: '#<:LU:1>', ty: ':LU', to: 'c', fr: ':LU' } },
      { input: { id: '2', op: { o: 'a' }, ty: 'Text', to: ':LU:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':LU:1' } },
      { input: { id: '3', op: { o: true }, ty: 'Boolean', to: ':LU:1', fr: 'c' } },
      { output: { id: '3', re: 106, ty: 'Integer', to: 'c', fr: ':LU:1' } },
    );
  });

  it("a protected name: the parent's code calls the overload, late-bound", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: '$new', to: ':LU', fr: 'c' } },
      { output: { id: '1', re: '#<:LU:1>', ty: ':LU', to: 'c', fr: ':LU' } },
      { input: { id: '2', op: { useH: 3 }, ty: 'Integer', to: ':LU:1', fr: 'c' } },
      { output: { id: '2', re: 30, ty: 'Integer', to: 'c', fr: ':LU:1' } },
      { input: { id: '3', op: { useHt: 't' }, ty: 'Text', to: ':LU:1', fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c', fr: ':LU:1' } },
    );
  });
});

describe('class::base — compile errors', () => {
  it('class.base is still a public member', () => {
    expect(() => compileSource(`
      T = () -> *{} ^ { @base = () -> 7 }
      U = T ^ *{
        @a = { x Integer = class.base(); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
  });
});
