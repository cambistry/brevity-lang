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
  @T = *(n Integer = 7) -> {
    seen Integer = n
    @seen = { return seen }
  }
  @Same = @T ^ *(n Integer) -> { super(n) }
  @Doubled = @T ^ *(label Text, n Integer) -> {
    super(n * 2)
    @label = { return label }
    @own = { return n }
  }
  @Bare = @T ^ *(n Integer) -> { super }
  @Defaulted = @T ^ *(n Integer) -> { super() }

  @N = *(a: Integer, b: Integer = 100) -> {
    @sum = { return a + b }
  }
  @NamedBare = @N ^ *(a: Integer, b: Integer) -> { super }
  @NamedSome = @N ^ *(a: Integer) -> { super(a: a + 1) }

  @O = *{
    got Integer = probe()
    probe = () -> 0
    @got = { return got }
  }
  @Ordered = @O ^ *(k Integer) -> {
    marker Integer = k
    super()
    after Integer = got + 1
    probe = () -> marker
    @after = { return after }
  }

  @A = *(x Integer) -> { @x = { return x } }
  @B = *(y Integer) -> { @y = { return y } }
  @AB = @A ^ @B ^ *(n Integer) -> {
    super[@A](n)
    super[@B](n * 10)
  }

  \ On the branches of an if
  @IT = *(n Integer) -> {
    seen *Integer = n
    @n = () -> n
  }
  @IU = @IT ^ *(k Integer) -> {
    x Integer = if k > 0 {
      super(k * 10)
      seen + 1
    } else {
      super(0)
      2
    }
    @x = () -> x
  }
  @IV = @IT ^ *(k Integer) -> {
    y *Integer = 0
    if k > 0 {
      super(k)
      y <- seen * 2
    } else {
      super(5)
    }
    @y = () -> y
  }
`;

describe('super — in a constructor', () => {
  it('passes an arg as is', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[3], '$new'], ty: [['Integer']], to: ':Same', from: 'c' } },
      { output: { id: '1', re: ['#<:Same:1>'], ty: [':Same'], to: 'c', from: ':Same' } },
      { input: { id: '2', op: 'seen', to: ':Same:1', from: 'c' } },
      { output: { id: '2', re: [3], ty: ['Integer'], to: 'c', from: ':Same:1' } },
    );
  });

  it("passes an amended arg; the parent's param and the subclass's are apart", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [['hi', 3], '$new'], ty: [['Text', 'Integer']], to: ':Doubled', from: 'c' } },
      { output: { id: '1', re: ['#<:Doubled:1>'], ty: [':Doubled'], to: 'c', from: ':Doubled' } },
      { input: { id: '2', op: 'seen', to: ':Doubled:1', from: 'c' } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'c', from: ':Doubled:1' } },
      { input: { id: '3', op: 'own', to: ':Doubled:1', from: 'c' } },
      { output: { id: '3', re: [3], ty: ['Integer'], to: 'c', from: ':Doubled:1' } },
      { input: { id: '4', op: 'label', to: ':Doubled:1', from: 'c' } },
      { output: { id: '4', re: ['hi'], ty: ['Text'], to: 'c', from: ':Doubled:1' } },
    );
  });

  it('bare super passes the args as received; super() passes none', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[4], '$new'], ty: [['Integer']], to: ':Bare', from: 'c' } },
      { output: { id: '1', re: ['#<:Bare:1>'], ty: [':Bare'], to: 'c', from: ':Bare' } },
      { input: { id: '2', op: 'seen', to: ':Bare:1', from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c', from: ':Bare:1' } },
      { input: { id: '3', op: [[4], '$new'], ty: [['Integer']], to: ':Defaulted', from: 'c' } },
      { output: { id: '3', re: ['#<:Defaulted:1>'], ty: [':Defaulted'], to: 'c', from: ':Defaulted' } },
      { input: { id: '4', op: 'seen', to: ':Defaulted:1', from: 'c' } },
      { output: { id: '4', re: [7], ty: ['Integer'], to: 'c', from: ':Defaulted:1' } },
    );
  });

  it('named args: bare super passes them by name; a left-out one takes its default', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[{ a: 1, b: 2 }], '$new'], ty: [[{ a: 'Integer', b: 'Integer' }]], to: ':NamedBare', from: 'c' } },
      { output: { id: '1', re: ['#<:NamedBare:1>'], ty: [':NamedBare'], to: 'c', from: ':NamedBare' } },
      { input: { id: '2', op: 'sum', to: ':NamedBare:1', from: 'c' } },
      { output: { id: '2', re: [3], ty: ['Integer'], to: 'c', from: ':NamedBare:1' } },
      { input: { id: '3', op: [[{ a: 1 }], '$new'], ty: [[{ a: 'Integer' }]], to: ':NamedSome', from: 'c' } },
      { output: { id: '3', re: ['#<:NamedSome:1>'], ty: [':NamedSome'], to: 'c', from: ':NamedSome' } },
      { input: { id: '4', op: 'sum', to: ':NamedSome:1', from: 'c' } },
      { output: { id: '4', re: [102], ty: ['Integer'], to: 'c', from: ':NamedSome:1' } },
    );
  });

  it("the parent's body runs at the super line", async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[5], '$new'], ty: [['Integer']], to: ':Ordered', from: 'c' } },
      { output: { id: '1', re: ['#<:Ordered:1>'], ty: [':Ordered'], to: 'c', from: ':Ordered' } },
      { input: { id: '2', op: 'got', to: ':Ordered:1', from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c', from: ':Ordered:1' } },
      { input: { id: '3', op: 'after', to: ':Ordered:1', from: 'c' } },
      { output: { id: '3', re: [6], ty: ['Integer'], to: 'c', from: ':Ordered:1' } },
    );
  });

  it('each of two parents is built with its own super[P]', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[2], '$new'], ty: [['Integer']], to: ':AB', from: 'c' } },
      { output: { id: '1', re: ['#<:AB:1>'], ty: [':AB'], to: 'c', from: ':AB' } },
      { input: { id: '2', op: 'x', to: ':AB:1', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c', from: ':AB:1' } },
      { input: { id: '3', op: 'y', to: ':AB:1', from: 'c' } },
      { output: { id: '3', re: [20], ty: ['Integer'], to: 'c', from: ':AB:1' } },
    );
  });
});

// `super` on each branch of an `if`, a statement or an expression: the base is
// built on the branch taken, at the call, so what follows it there reads the base.
describe('super — in a constructor, on the branches of an if', () => {
  it('as a statement: the branch taken builds the base, and reads it after', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[4], '$new'], ty: [['Integer']], to: ':IV', from: 'c' } },
      { output: { id: '1', re: ['#<:IV:1>'], ty: [':IV'], to: 'c', from: ':IV' } },
      { input: { id: '2', op: 'n', to: ':IV:1', from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c', from: ':IV:1' } },
      { input: { id: '3', op: 'y', to: ':IV:1', from: 'c' } },
      { output: { id: '3', re: [8], ty: ['Integer'], to: 'c', from: ':IV:1' } },
      { input: { id: '4', op: [[0], '$new'], ty: [['Integer']], to: ':IV', from: 'c' } },
      { output: { id: '4', re: ['#<:IV:2>'], ty: [':IV'], to: 'c', from: ':IV' } },
      { input: { id: '5', op: 'n', to: ':IV:2', from: 'c' } },
      { output: { id: '5', re: [5], ty: ['Integer'], to: 'c', from: ':IV:2' } },
      { input: { id: '6', op: 'y', to: ':IV:2', from: 'c' } },
      { output: { id: '6', re: [0], ty: ['Integer'], to: 'c', from: ':IV:2' } },
    );
  });


  it('in an expression: the branch taken builds the base, and its value reads it', async () => {
    await expectBehavior(constructors,
      { input: { id: '1', op: [[3], '$new'], ty: [['Integer']], to: ':IU', from: 'c' } },
      { output: { id: '1', re: ['#<:IU:1>'], ty: [':IU'], to: 'c', from: ':IU' } },
      { input: { id: '2', op: 'n', to: ':IU:1', from: 'c' } },
      { output: { id: '2', re: [30], ty: ['Integer'], to: 'c', from: ':IU:1' } },
      { input: { id: '3', op: 'x', to: ':IU:1', from: 'c' } },
      { output: { id: '3', re: [31], ty: ['Integer'], to: 'c', from: ':IU:1' } },
      { input: { id: '4', op: [[-1], '$new'], ty: [['Integer']], to: ':IU', from: 'c' } },
      { output: { id: '4', re: ['#<:IU:2>'], ty: [':IU'], to: 'c', from: ':IU' } },
      { input: { id: '5', op: 'n', to: ':IU:2', from: 'c' } },
      { output: { id: '5', re: [0], ty: ['Integer'], to: 'c', from: ':IU:2' } },
      { input: { id: '6', op: 'x', to: ':IU:2', from: 'c' } },
      { output: { id: '6', re: [2], ty: ['Integer'], to: 'c', from: ':IU:2' } },
    );
  });
});

describe('super — in a constructor — compile errors', () => {
  it('a parent that names no class is not in scope', () => {
    expect(() => compileSource(`
      U = Nope ^ *{
        super()
      }
      @go = () -> 1
    `)).toThrow("In 'U', 'Nope' is not a class in scope");
  });

  it('a parent named without its @ is not in scope', () => {
    expect(() => compileSource(`
      @Box = *{ @get = () -> 1 }
      U = Box ^ *{
        super()
      }
      @go = () -> 1
    `)).toThrow("'Box' isn't in scope — the public class is '@Box'");
  });

  it("a base name read before the super line", () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = seen + 1
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super': the base is built at that line");
  });

  it("a base function called before the super line, or in its args", () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = h()
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'h' in 'U' is the base's, read before 'super'");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(seen)
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super'");
  });

  it('called on one branch of an if', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = if n > 0 {
          super(n)
          1
        } else {
          2
        }
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U' is called on one branch of an 'if': an 'if' whose branch calls 'super' needs an 'else' that calls it too");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer | null = if n > 0 {
          super(n)
          1
        }
      }
      @go = () -> 1
    `))
      .toThrow("needs an 'else' that calls it too");
  });

  it('on a branch, more than once or not as a statement of it', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = if n > 0 {
          super(n)
          super(n)
          1
        } else {
          super(0)
          2
        }
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': in an 'if', each branch calls 'super' once, as a statement of the branch");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = if n > 0 {
          y Integer = if n > 1 {
            super(n)
            1
          } else {
            super(1)
            2
          }
          y
        } else {
          super(0)
          2
        }
      }
      @go = () -> 1
    `))
      .toThrow("in an 'if', each branch calls 'super' once, as a statement of the branch");
  });

  it('a base name read on a branch above its super, or in the if\'s condition', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        x Integer = if n > 0 {
          y Integer = seen
          super(n)
          y
        } else {
          super(0)
          2
        }
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super'");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        if seen > 0 {
          super(n)
        } else {
          super(0)
        }
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super'");
  });

  it('in a loop', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        xs List[Integer] = [1, 2]
        ys List[Integer] = over(xs) (x Integer) -> {
          super(x)
          x
        }
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U' runs once: it can't be in a loop or a function");
  });

  it('twice', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(n)
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'U' is called twice: the base is built once");
  });

  it("never, in a constructor of its own that doesn't define the parent's interface", () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        @x = () -> 1
      }
      @go = () -> 1
    `))
      .toThrow("'U' never calls 'super(…)', so it has no base for 'T', and must define the whole public interface of 'T'; missing: '@seen' (0 args)");
  });

  it('bare super with two parents', () => {
    expect(() => compileSource(`
      A = *{}
      B = *{}
      C = A ^ B ^ *(n Integer) -> {
        super
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'C' is ambiguous: 'C' has parents 'A' and 'B' — write 'super[A](…)' and 'super[B](…)'");
    expect(() => compileSource(`
      A = *{}
      B = *{}
      C = A ^ B ^ *(n Integer) -> {
        super()
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'C' is ambiguous");
  });

  it('one of two parents never built, with no interface to define, is no base for it', () => {
    expect(() => compileSource(`
      A = *{}
      B = *{}
      C = A ^ B ^ *(n Integer) -> {
        super[A]()
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it('super[X] for a class that is not a parent', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      V = *{}
      U = T ^ *(n Integer) -> {
        super[V](n)
      }
      @go = () -> 1
    `))
      .toThrow("'super[V](…)' in 'U': 'V' isn't a parent of 'U'");
  });

  it('in a class with no parent', () => {
    expect(() => compileSource(`
      V = *(n Integer) -> {
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'V': 'super' builds the base, and 'V' has no parent");
  });

  it("args that don't fit the parent's params", () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(n, n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'T' takes 1 positional arg, got 2");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(m: n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'T' has no param 'm'");
    expect(() => compileSource(`
      S = *(a Integer) -> {}
      U = S ^ *(n Integer) -> {
        super()
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'S' takes 'a', which isn't passed");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(label Text, n Integer) -> {
        super
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'U' (its args as received): 'T' takes 1 positional arg, got 2");
  });

  it("an arg of the wrong type for the parent's param", () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Text) -> {
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("Cannot bind 'n Integer' to 'n', which is Text");
  });

  it('super stays reserved', () => {
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super = 1
      }
      @go = () -> 1
    `)).toThrow("'super' is a keyword and can't name a cell");
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(n)
        @x = () -> super.seen()
      }
      @go = () -> 1
    `)).toThrow('Unexpected token in expression: DOT');
    expect(() => compileSource(`
      T = *(n Integer = 7) -> {
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ *(n Integer) -> {
        super(n)
        @x = () -> super::h()
      }
      @go = () -> 1
    `)).toThrow('Unexpected token in expression: DCOLON');
  });
});

// `super` in a function: the base's same function. `super(args)` in `h` is
// `base::h(args)`, in `@h` it's `base.h(args)`.
const functions = String.raw`
  @T = *{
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
  @U = @T ^ *{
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
  @NT = *(n Integer) -> {
    k Integer = 10 / n
    @total *Integer = 0
    @get = { return k }
    @add = (x Integer) -> x + k
  } ^ {
    prot *Integer = 2
  }
  @NU = @NT ^ *(m Integer) -> {
    @total *Integer = m
    @get = { return m }
    @add = (x Integer) -> { y Integer = x + m; return y }
    @fromBlock = { x Integer = @NT::prot + m; return x }
  }
  take = (t @NT) -> { x Integer = t.get(); return x }
  @viaParent = { u = @NU(4); x Integer = take(u); return x }

  \ << on an inherited name
  @LT = *{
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

describe('super — in a function', () => {
  it('protected, bare: the parent layer\'s h with the args as received, late-bound', async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[4], 'useH'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [50], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it('public, with args', async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[4], 'a'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [10], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("the parent's function, run through super, uses the subclass's overrides", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[1], 'c'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [1020], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it('super() passes none, so the parent takes its default; bare super passes the args', async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[5], 'd'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [103], ty: ['Integer'], to: 'c', from: ':U:1' } },
      { input: { id: '3', op: [[5], 'e'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '3', re: [105], ty: ['Integer'], to: 'c', from: ':U:1' } },
      { input: { id: '4', op: [[{ k: 1 }], 'nm'], ty: [[{ k: 'Integer' }]], to: ':U:1', from: 'c' } },
      { output: { id: '4', re: [2], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("dispatches over the parent's clauses", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[1], 'o'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [12], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("in a lambda, super is the enclosing function's", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: [[1], 'lam'], ty: [['Integer']], to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [8], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("two levels: each layer's super is its own parent's", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':V', from: 'c' } },
      { output: { id: '1', re: ['#<:V:1>'], ty: [':V'], to: 'c', from: ':V' } },
      { input: { id: '2', op: [[4], 'useH'], ty: [['Integer']], to: ':V:1', from: 'c' } },
      { output: { id: '2', re: [53], ty: ['Integer'], to: 'c', from: ':V:1' } },
    );
  });
});

describe('super — in a function — compile errors', () => {
  it('in a function no parent defines', () => {
    expect(() => compileSource(`
      T = *{
        h = (n Integer) -> n + 1
        @a = (x Integer) -> x * 2
      }
      U = T ^ *{
        @z = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@z' of 'U': 'T' has no public 'z'");
    expect(() => compileSource(`
      T = *{
        h = (n Integer) -> n + 1
        @a = (x Integer) -> x * 2
      }
      U = T ^ *{
        k = () -> super()
      }
      @go = () -> 1
    `)).toThrow("'super(…)' in 'k' of 'U': 'T' has no protected 'k'");
  });

  it('in a class with no parent, or the file', () => {
    expect(() => compileSource(`
      V = *{
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of 'V': 'super' calls '@f' one layer up, and 'V' has no parent");
    expect(() => compileSource(`
      @f = () -> super
      @go = () -> 1
    `)).toThrow("'super' in '@f' of this file: 'super' calls '@f' one layer up, and it has none");
  });

  it('bare super, or super(…), with two parents', () => {
    expect(() => compileSource(`
      A = *{ @f = () -> 1 }
      B = *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of 'C' is ambiguous: 'C' has parents 'A' and 'B' — write 'super[A](…)' or 'super[B](…)'");
    expect(() => compileSource(`
      A = *{ @f = () -> 1 }
      B = *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = () -> super()
      }
      @go = () -> 1
    `)).toThrow("'super(…)' in '@f' of 'C' is ambiguous");
  });

  it('super[A](…) picks a direct parent, and only a direct one', () => {
    expect(() => compileSource(`
      A = *{ @f = () -> 1 }
      B = *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = { x Integer = super[A]() + super[B](); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
    expect(() => compileSource(`
      A = *{ @f = () -> 1 }
      B = A ^ *{}
      C = B ^ *{
        @f = () -> super[A]()
      }
      @go = () -> 1
    `)).toThrow("'super[A](…)' in 'C': 'A' isn't a direct parent of 'C'");
  });

  it('in a private function', () => {
    expect(() => compileSource(`
      T = *{
        h = (n Integer) -> n + 1
        @a = (x Integer) -> x * 2
      }
      U = T ^ *{
        #h = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '#h' of 'U': a private function has no parent layer");
  });

  it("bare super in a lambda whose param hides the function's", () => {
    expect(() => compileSource(`
      T = *{
        h = (n Integer) -> n + 1
        @a = (x Integer) -> x * 2
      }
      U = T ^ *{
        h = (n Integer) -> {
          g = (n Integer) -> super
          return g(1)
        }
      }
      @go = () -> 1
    `))
      .toThrow("Bare 'super' in 'h' of 'U': the param 'n' of a function inside it hides h's — pass the args: 'super(…)'");
  });
});

// A constructor that never calls `super` builds no base: the parent's state isn't
// there and its constructor doesn't run. It's legal only when the subclass defines
// the parent's whole public interface, by name and arity.
describe('super — never called: no base', () => {
  it("builds with none of the parent's state, and doesn't run its constructor", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[4], '$new'], ty: [['Integer']], to: ':NU', from: 'c' } },
      { output: { id: '1', re: ['#<:NU:1>'], ty: [':NU'], to: 'c', from: ':NU' } },
      { input: { id: '2', op: 'get', to: ':NU:1', from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c', from: ':NU:1' } },
      { input: { id: '3', op: [[1], 'add'], ty: [['Integer']], to: ':NU:1', from: 'c' } },
      { output: { id: '3', re: [5], ty: ['Integer'], to: 'c', from: ':NU:1' } },
    );
  });

  it("reaches the parent's class block", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[4], '$new'], ty: [['Integer']], to: ':NU', from: 'c' } },
      { output: { id: '1', re: ['#<:NU:1>'], ty: [':NU'], to: 'c', from: ':NU' } },
      { input: { id: '2', op: 'fromBlock', to: ':NU:1', from: 'c' } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'c', from: ':NU:1' } },
    );
  });

  it('is still accepted where the parent is expected', async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: 'viaParent', from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('super — never called: no base — compile errors', () => {
  it('the whole public interface, defined, compiles', () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it('a public function missing, or with another arity', () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
      }
      @go = () -> 1
    `))
      .toThrow("'U' never calls 'super(…)', so it has no base for 'T', and must define the whole public interface of 'T'; missing: '@add' (1 arg)");
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = () -> 2
      }
      @go = () -> 1
    `))
      .toThrow("missing: '@add' (1 arg)");
  });

  it('a public cell missing', () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @get = { return 1 }
        @add = (x Integer) -> x + 2
      }
      @go = () -> 1
    `))
      .toThrow("missing: '@total' (a cell)");
  });

  it('per parent, when there are several', () => {
    expect(() => compileSource(`
      A = *{ @a = () -> 1 }
      B = *{ @b = () -> 2 }
      C = A ^ B ^ *(n Integer) -> {
        super[A]()
      }
      @go = () -> 1
    `))
      .toThrow("'C' never calls 'super[B](…)', so it has no base for 'B', and must define the whole public interface of 'B'; missing: '@b' (0 args)");
    expect(() => compileSource(`
      A = *{ @a = () -> 1 }
      B = *{ @b = () -> 2 }
      C = A ^ B ^ *(n Integer) -> {
        super[A]()
        @b = () -> 3
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it("a protected name of the parent's that the subclass doesn't define", () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        @p = { x Integer = h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'h' isn't in scope — it's 'T''s, and 'U' has no base for 'T' (it never calls 'super'): define it in 'U'");
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        @p = { return count }
      }
      @go = () -> 1
    `))
      .toThrow("'count' isn't in scope — it's 'T''s");
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        h = () -> 9
        @p = { x Integer = h(); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it('super, base:: and base. in its functions', () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> { y Integer = super(x); return y }
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in '@add' of 'U': 'U' has no base for 'T' (it never calls 'super(…)')");
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        @q = { x Integer = base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'base::h' in 'U': 'U' has no base for 'T'");
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        @q = { x Integer = base.get(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'base.get' in 'U': 'U' has no base for 'T'");
  });

  it('super on some paths but not all is still an error', () => {
    expect(() => compileSource(`
      T = *(n Integer) -> {
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ *(m Integer) -> {
        @total *Integer = 5
        @get = { return 1 }
        @add = (x Integer) -> x + 2
        x Integer = if m > 0 {
          super(m)
          1
        } else {
          2
        }
      }
      @go = () -> 1
    `))
      .toThrow("needs an 'else' that calls it too");
  });
});

// `super` in a class block: the parent block's same function, run for the extending
// block, late-bound. A class block that extends another always has a base.
const blocks = String.raw`
  A = *{} ^ {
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
  @G = *{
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
  @N = @T ^ *(m Integer) -> {
    @kind = () -> 3
    @who = { x Integer = class::base::h() + m; return x }
    @whoPub = () -> 0
    @make = () -> 0
  }

  \ class::base — a write
  @WG = *{} ^ {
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
  RG = *{} ^ {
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
      { input: { id: '1', op: 'publicSuper', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it("protected, bare: the parent block's h, which reads the cell the block redeclares", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'protectedSuper', from: 'c' } },
      { output: { id: '1', re: [210], ty: ['Integer'], to: 'c' } },
    );
  });

  it("base:: reads the parent block's own cell", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'parentCount', from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });

  it("two levels: each block's super is its own parent block's", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: 'twoLevels', from: 'c' } },
      { output: { id: '1', re: [102], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('super — in a class block — compile errors', () => {
  it('in a block with no parent block', () => {
    expect(() => compileSource(`
      A = *{} ^ {
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of the class block of 'A': 'super' calls '@f' one layer up, and it has none");
  });

  it("a function the parent block doesn't define", () => {
    expect(() => compileSource(`
      A = *{} ^ {
        @f = () -> 1
      }
      B = A ^ {
        @g = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@g' of");
  });
});

// `class::base` is the running class's parent: in `T`'s code running for a `U`, it's
// `T`. `class::base::h` is the parent's class-block `h`, `class::base.f` its public
// `@f`, `class::base(…)` a new actor of the parent class.
describe('class::base', () => {
  it("is the running class's parent: G for a T, T for a U running T's code", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[], '$new'], to: ':T', from: 'c' } },
      { output: { id: '1', re: ['#<:T:1>'], ty: [':T'], to: 'c', from: ':T' } },
      { input: { id: '2', op: 'who', to: ':T:1', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c', from: ':T:1' } },
      { input: { id: '3', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '3', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '4', op: 'who', to: ':U:1', from: 'c' } },
      { output: { id: '4', re: [10], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("class::base.f is the parent's public class-block @f", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[], '$new'], to: ':T', from: 'c' } },
      { output: { id: '1', re: ['#<:T:1>'], ty: [':T'], to: 'c', from: ':T' } },
      { input: { id: '2', op: 'whoPub', to: ':T:1', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c', from: ':T:1' } },
      { input: { id: '3', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '3', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '4', op: 'whoPub', to: ':U:1', from: 'c' } },
      { output: { id: '4', re: [20], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it('class::base(…) builds a separate actor of the parent class', async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: 'make', to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });

  it("a subclass with no base reaches its parent's class block", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[5], '$new'], ty: [['Integer']], to: ':N', from: 'c' } },
      { output: { id: '1', re: ['#<:N:1>'], ty: [':N'], to: 'c', from: ':N' } },
      { input: { id: '2', op: 'who', to: ':N:1', from: 'c' } },
      { output: { id: '2', re: [15], ty: ['Integer'], to: 'c', from: ':N:1' } },
    );
  });
});

// `class::base::x <- v` writes the parent's class-block cell, read back through
// the class, which inherits it.
describe('class::base — a write', () => {
  it("writes the parent block's cell", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[], '$new'], to: ':WT', from: 'c' } },
      { output: { id: '1', re: ['#<:WT:1>'], ty: [':WT'], to: 'c', from: ':WT' } },
      { input: { id: '2', op: 'counts', to: ':WT:1', from: 'c' } },
      { output: { id: '2', re: [{ base: 3, own: 3 }], ty: [{ base: 'Integer', own: 'Integer' }], to: 'c', from: ':WT:1' } },
      { input: { id: '3', op: 'resetBase!', to: ':WT:1', from: 'c' } },
      { output: { id: '3', re: ['#<:WT:1>'], ty: [':WT'], to: 'c', from: ':WT:1' } },
      { input: { id: '4', op: 'counts', to: ':WT:1', from: 'c' } },
      { output: { id: '4', re: [{ base: 0, own: 0 }], ty: [{ base: 'Integer', own: 'Integer' }], to: 'c', from: ':WT:1' } },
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
      { input: { id: '1', op: [[], '$new'], to: ':RT', from: 'c' } },
      { output: { id: '1', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT' } },
      { input: { id: '2', op: 'counts', to: ':RT:1', from: 'c' } },
      { output: { id: '2', re: [{ base: 3, g: 3, own: 5, pub: 30, ownPub: 50, shared: 8 }], ty: [{ base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }], to: 'c', from: ':RT:1' } },
    );
  });

  it("writes the parent block's cell, by class::base and by the parent's name", async () => {
    await expectBehavior(blocks,
      { input: { id: '1', op: [[], '$new'], to: ':RT', from: 'c' } },
      { output: { id: '1', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT' } },
      { input: { id: '2', op: 'resetBase!', to: ':RT:1', from: 'c' } },
      { output: { id: '2', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT:1' } },
      { input: { id: '3', op: 'counts', to: ':RT:1', from: 'c' } },
      { output: { id: '3', re: [{ base: 0, g: 0, own: 5, pub: 30, ownPub: 50, shared: 8 }], ty: [{ base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }], to: 'c', from: ':RT:1' } },
      { input: { id: '4', op: 'setG!', to: ':RT:1', from: 'c' } },
      { output: { id: '4', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT:1' } },
      { input: { id: '5', op: 'setPub!', to: ':RT:1', from: 'c' } },
      { output: { id: '5', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT:1' } },
      { input: { id: '6', op: 'setShared!', to: ':RT:1', from: 'c' } },
      { output: { id: '6', re: ['#<:RT:1>'], ty: [':RT'], to: 'c', from: ':RT:1' } },
      { input: { id: '7', op: 'counts', to: ':RT:1', from: 'c' } },
      { output: { id: '7', re: [{ base: 7, g: 7, own: 5, pub: 31, ownPub: 50, shared: 9 }], ty: [{ base: 'Integer', g: 'Integer', own: 'Integer', pub: 'Integer', ownPub: 'Integer', shared: 'Integer' }], to: 'c', from: ':RT:1' } },
    );
  });
});

// `f << clause` on a name the class inherits adds to the inherited clause list: the
// parent's clauses first (the earlier wins), then the class's. A `super` in an added
// clause dispatches over the parent's clauses only. A protected name works the same,
// and the parent's own code calling it sees the added clause.
describe('<< on an inherited name', () => {
  it("the parent's clause answers its own profile", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':LU', from: 'c' } },
      { output: { id: '1', re: ['#<:LU:1>'], ty: [':LU'], to: 'c', from: ':LU' } },
      { input: { id: '2', op: [[4], 'o'], ty: [['Integer']], to: ':LU:1', from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c', from: ':LU:1' } },
    );
  });

  it('an added clause answers its profile; super in it is the parent\'s', async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':LU', from: 'c' } },
      { output: { id: '1', re: ['#<:LU:1>'], ty: [':LU'], to: 'c', from: ':LU' } },
      { input: { id: '2', op: [['a'], 'o'], ty: [['Text']], to: ':LU:1', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c', from: ':LU:1' } },
      { input: { id: '3', op: [[true], 'o'], ty: [['Boolean']], to: ':LU:1', from: 'c' } },
      { output: { id: '3', re: [106], ty: ['Integer'], to: 'c', from: ':LU:1' } },
    );
  });

  it("a protected name: the parent's code calls the clause list, late-bound", async () => {
    await expectBehavior(functions,
      { input: { id: '1', op: [[], '$new'], to: ':LU', from: 'c' } },
      { output: { id: '1', re: ['#<:LU:1>'], ty: [':LU'], to: 'c', from: ':LU' } },
      { input: { id: '2', op: [[3], 'useH'], ty: [['Integer']], to: ':LU:1', from: 'c' } },
      { output: { id: '2', re: [30], ty: ['Integer'], to: 'c', from: ':LU:1' } },
      { input: { id: '3', op: [['t'], 'useHt'], ty: [['Text']], to: ':LU:1', from: 'c' } },
      { output: { id: '3', re: [7], ty: ['Integer'], to: 'c', from: ':LU:1' } },
    );
  });
});

describe('<< on an inherited name — compile errors', () => {
  it('with two parents that define it: start it with = and name the parent', () => {
    expect(() => compileSource(`
      A = *{
        @f = (n Integer) -> 1
      }
      B = *{
        @f = (n Integer) -> 2
      }
      C = A ^ B ^ *{
        @f << (t Text) -> 3
      }
      @go = () -> 1
    `))
      .toThrow("'@f <<' in 'C': 'C' has parents 'A' and 'B' that define '@f' — start it with '@f = …' and call 'super[…](…)'");
  });
});

describe('class::base — compile errors', () => {
  it('in a class with no parent', () => {
    expect(() => compileSource(`
      V = *{
        @a = { x Integer = class::base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'class::base' in 'V': it's the running class's parent, and 'V' has no parent");
  });

  it('with two parents: write the parent\'s name', () => {
    expect(() => compileSource(`
      A = *{} ^ { h = () -> 1 }
      B = *{}
      C = A ^ B ^ *{
        @a = { x Integer = class::base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'class::base' in 'C': 'C' has parents 'A' and 'B' — write the parent's name");
  });

  it('outside a class', () => {
    expect(() => compileSource(`
      @a = { x Integer = class::base::h(); return x }
      @go = () -> 1
    `))
      .toThrow("'class::base' in this file: it names the parent of the class of an actor built by a class, and this one isn't");
  });

  it('class.base is still a public member', () => {
    expect(() => compileSource(`
      T = *{} ^ { @base = () -> 7 }
      U = T ^ *{
        @a = { x Integer = class.base(); return x }
      }
      @go = () -> 1
    `)).not.toThrow();
  });
});
