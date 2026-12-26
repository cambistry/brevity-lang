import { compileTree } from '../helpers.js';

describe('super — in a constructor — compile errors', () => {
  it('a parent that names no class is not in scope', () => {
    expect(() => compileTree(`
      U = Nope ^ *{
        super()
      }
      @go = () -> 1
    `)).toThrow("In 'U', 'Nope' is not a class in scope");
  });

  it('a parent named without its @ is not in scope', () => {
    expect(() => compileTree(`
      @Box = () -> *{ @get = () -> 1 }
      U = Box ^ *{
        super()
      }
      @go = () -> 1
    `)).toThrow("'Box' isn't in scope — the public class is '@Box'");
  });

  it("a base name read before the super line", () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        x Integer = seen + 1
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super': the base is built at that line");
  });

  it("a base function called before the super line, or in its args", () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        x Integer = h()
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'h' in 'U' is the base's, read before 'super'");
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(seen)
      }
      @go = () -> 1
    `))
      .toThrow("'seen' in 'U' is the base's, read before 'super'");
  });

  it('called on one branch of an if', () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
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
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(n)
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'U' is called twice: the base is built once");
  });

  it("never, in a constructor of its own that doesn't define the parent's interface", () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        @x = () -> 1
      }
      @go = () -> 1
    `))
      .toThrow("'U' never calls 'super(…)', so it has no base for 'T', and must define the whole public interface of 'T'; missing: '@seen' (0 args)");
  });

  it('bare super with two parents', () => {
    expect(() => compileTree(`
      A = () -> *{}
      B = () -> *{}
      C = A ^ B ^ (n Integer) -> *{
        super
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'C' is ambiguous: 'C' has parents 'A' and 'B' — write 'super[A](…)' and 'super[B](…)'");
    expect(() => compileTree(`
      A = () -> *{}
      B = () -> *{}
      C = A ^ B ^ (n Integer) -> *{
        super()
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'C' is ambiguous");
  });

  it('super[X] for a class that is not a parent', () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      V = () -> *{}
      U = T ^ (n Integer) -> *{
        super[V](n)
      }
      @go = () -> 1
    `))
      .toThrow("'super[V](…)' in 'U': 'V' isn't a parent of 'U'");
  });

  it('in a class with no parent', () => {
    expect(() => compileTree(`
      V = (n Integer) -> *{
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'V': 'super' builds the base, and 'V' has no parent");
  });

  it("args that don't fit the parent's params", () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(n, n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'T' takes 1 positional arg, got 2");
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(m: n)
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'T' has no param 'm'");
    expect(() => compileTree(`
      S = (a Integer) -> *{}
      U = S ^ (n Integer) -> *{
        super()
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in 'U': 'S' takes 'a', which isn't passed");
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (label Text, n Integer) -> *{
        super
      }
      @go = () -> 1
    `))
      .toThrow("'super' in 'U' (its args as received): 'T' takes 1 positional arg, got 2");
  });

  it("an arg of the wrong type for the parent's param", () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Text) -> *{
        super(n)
      }
      @go = () -> 1
    `))
      .toThrow("Cannot bind 'n Integer' to 'n', which is Text");
  });

  it('super stays reserved', () => {
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super = 1
      }
      @go = () -> 1
    `)).toThrow("'super' is a keyword and can't name a cell");
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(n)
        @x = () -> super.seen()
      }
      @go = () -> 1
    `)).toThrow('Unexpected token in expression: DOT');
    expect(() => compileTree(`
      T = (n Integer = 7) -> *{
        seen Integer = n
        h = () -> n
        @seen = { return seen }
      }
      U = T ^ (n Integer) -> *{
        super(n)
        @x = () -> super::h()
      }
      @go = () -> 1
    `)).toThrow('Unexpected token in expression: DCOLON');
  });
});

describe('super — in a function — compile errors', () => {
  it('in a function no parent defines', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = (n Integer) -> n + 1
        @a = (x Integer) -> x * 2
      }
      U = T ^ *{
        @z = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@z' of 'U': 'T' has no public 'z'");
    expect(() => compileTree(`
      T = () -> *{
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
    expect(() => compileTree(`
      V = () -> *{
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of 'V': 'super' calls '@f' one layer up, and 'V' has no parent");
    expect(() => compileTree(`
      @f = () -> super
      @go = () -> 1
    `)).toThrow("'super' in '@f' of this file: 'super' calls '@f' one layer up, and it has none");
  });

  it('bare super, or super(…), with two parents', () => {
    expect(() => compileTree(`
      A = () -> *{ @f = () -> 1 }
      B = () -> *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of 'C' is ambiguous: 'C' has parents 'A' and 'B' — write 'super[A](…)' or 'super[B](…)'");
    expect(() => compileTree(`
      A = () -> *{ @f = () -> 1 }
      B = () -> *{ @f = () -> 2 }
      C = A ^ B ^ *{
        @f = () -> super()
      }
      @go = () -> 1
    `)).toThrow("'super(…)' in '@f' of 'C' is ambiguous");
  });

  it('super[A](…) picks a direct parent, and only a direct one', () => {
    expect(() => compileTree(`
      A = () -> *{ @f = () -> 1 }
      B = A ^ *{}
      C = B ^ *{
        @f = () -> super[A]()
      }
      @go = () -> 1
    `)).toThrow("'super[A](…)' in 'C': 'A' isn't a direct parent of 'C'");
  });

  it('in a private function', () => {
    expect(() => compileTree(`
      T = () -> *{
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
    expect(() => compileTree(`
      T = () -> *{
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

describe('super — never called: no base — compile errors', () => {
  it('a public function missing, or with another arity', () => {
    expect(() => compileTree(`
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
      }
      @go = () -> 1
    `))
      .toThrow("'U' never calls 'super(…)', so it has no base for 'T', and must define the whole public interface of 'T'; missing: '@add' (1 arg)");
    expect(() => compileTree(`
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
        @add = () -> 2
      }
      @go = () -> 1
    `))
      .toThrow("missing: '@add' (1 arg)");
  });

  it('a public cell missing', () => {
    expect(() => compileTree(`
      T = (n Integer) -> *{
        count *Integer = n
        @total *Integer = 0
        h = () -> n + 1
        @get = { return count }
        @add = (x Integer) -> x + 1
      }
      U = T ^ (m Integer) -> *{
        @get = { return 1 }
        @add = (x Integer) -> x + 2
      }
      @go = () -> 1
    `))
      .toThrow("missing: '@total' (a cell)");
  });

  it('per parent, when there are several', () => {
    expect(() => compileTree(`
      A = () -> *{ @a = () -> 1 }
      B = () -> *{ @b = () -> 2 }
      C = A ^ B ^ (n Integer) -> *{
        super[A]()
      }
      @go = () -> 1
    `))
      .toThrow("'C' never calls 'super[B](…)', so it has no base for 'B', and must define the whole public interface of 'B'; missing: '@b' (0 args)");
  });

  it("a protected name of the parent's that the subclass doesn't define", () => {
    expect(() => compileTree(`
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
        @p = { x Integer = h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'h' isn't in scope — it's 'T''s, and 'U' has no base for 'T' (it never calls 'super'): define it in 'U'");
    expect(() => compileTree(`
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
        @p = { return count }
      }
      @go = () -> 1
    `))
      .toThrow("'count' isn't in scope — it's 'T''s");
  });

  it('super, base:: and base. in its functions', () => {
    expect(() => compileTree(`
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
        @add = (x Integer) -> { y Integer = super(x); return y }
      }
      @go = () -> 1
    `))
      .toThrow("'super(…)' in '@add' of 'U': 'U' has no base for 'T' (it never calls 'super(…)')");
    expect(() => compileTree(`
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
        @q = { x Integer = base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'base::h' in 'U': 'U' has no base for 'T'");
    expect(() => compileTree(`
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
        @q = { x Integer = base.get(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'base.get' in 'U': 'U' has no base for 'T'");
  });

  it('super on some paths but not all is still an error', () => {
    expect(() => compileTree(`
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

describe('super — in a class block — compile errors', () => {
  it('in a block with no parent block', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of the class block of 'A': 'super' calls '@f' one layer up, and it has none");
  });

  it("a function the parent block doesn't define", () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        @f = () -> 1
      }
      B = A ^ {
        @g = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@g' of");
  });
});

describe('<< on an inherited name — compile errors', () => {
  it('with two parents that define it: start it with = and name the parent', () => {
    expect(() => compileTree(`
      A = () -> *{
        @f = (n Integer) -> 1
      }
      B = () -> *{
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
    expect(() => compileTree(`
      V = () -> *{
        @a = { x Integer = class::base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'class::base' in 'V': it's the running class's parent, and 'V' has no parent");
  });

  it('with two parents: write the parent\'s name', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ { h = () -> 1 }
      B = () -> *{}
      C = A ^ B ^ *{
        @a = { x Integer = class::base::h(); return x }
      }
      @go = () -> 1
    `))
      .toThrow("'class::base' in 'C': 'C' has parents 'A' and 'B' — write the parent's name");
  });

  it('outside a class', () => {
    expect(() => compileTree(`
      @a = { x Integer = class::base::h(); return x }
      @go = () -> 1
    `))
      .toThrow("'class::base' in this file: it names the parent of the class of an actor built by a class, and this one isn't");
  });
});
