import { compileTree } from '../helpers.js';

describe('class and :: — what comes after `::`', () => {
  it('a public cell', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = { return class::count } } ^ { @count *Integer = 1 }
    `)).toThrow(/^'count' is public: write 'class\.count'$/);
  });

  it('a public cell, by the class\'s name', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = { return C::count } } ^ { @count *Integer = 1 }
    `)).toThrow(/^'count' is public: write 'C\.count'$/);
  });

  it('a write to a public cell', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @w! = { class::count <- 2 } } ^ { @count *Integer = 1 }
    `)).toThrow(/^'count' is public: write 'class\.count'$/);
  });

  it('a public function', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = {
        x Integer = C::pubFn()
        return x
      } } ^ { @pubFn = () -> 1 }
    `)).toThrow(/^'pubFn' is public: write 'C\.pubFn\(\)'$/);
  });

  it('a name the class block doesn\'t declare', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = { return C::nope } } ^ { prot *Integer = 1 }
    `)).toThrow(/^No protected member 'nope' in 'C'$/);
  });

  it('a function, not called', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = { return C::h } } ^ { h = () -> 1 }
    `)).toThrow(/^'C::h' is a function: call it, 'C::h\(\)'$/);
  });

  it('a write to a cell that isn\'t `*`', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @w! = { class::prot <- 2 } } ^ { prot Integer = 1 }
    `)).toThrow(/^Cannot set 'prot' — it's a cell of .* that isn't '\*', so it can't be set$/);
  });

  it('a write from the constructor block, without the `!`', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{
        class::prot <- s
      } ^ { prot *Integer = 0 }
    `)).toThrow(/^Class 'C' writes \(prot <- …\) while constructing, so it must be named 'C!'/);
  });

  it('a type is still a type, not a value', () => {
    expect(() => compileTree(`
      C = () -> *{
        term P(Integer)
        @r = () -> 1
      }
      @go = { return C::P }
    `)).toThrow(/^'C::P' is a type, not a value$/);
  });
});

describe('class and :: — only within the class\'s family', () => {
  it('a read from the file', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 } ^ { prot *Integer = 1 }
      @go = { return C::prot }
    `)).toThrow(/^'C::prot' — a protected member of 'C' is reached only from its family: its actors and its subclasses' actors$/);
  });

  it('a read from another class', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 } ^ { prot *Integer = 1 }
      D = () -> *{ @r = { return C::prot } }
    `)).toThrow(/^'C::prot' — a protected member of 'C' is reached only from its family/);
  });

  it('a call from another class', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 } ^ { h = () -> 1 }
      D = () -> *{ @r = {
        x Integer = C::h()
        return x
      } }
    `)).toThrow(/^'C::h\(\)' — a protected member of 'C' is reached only from its family/);
  });

  it('a write from another class', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 } ^ { prot *Integer = 1 }
      D = () -> *{ @w! = { C::prot <- 2 } }
    `)).toThrow(/^'C::prot <- …' — a protected member of 'C' is reached only from its family/);
  });

  it('a class with no class block', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 }
      D = () -> *{ @r = { return C::prot } }
    `)).toThrow(/^'C::prot' — 'C' has no class block, so it has no protected members to reach$/);
  });
});

describe('class — where it names a class', () => {
  it('in a class block', () => {
    expect(() => compileTree(`
      C = (s Integer) -> *{ @r = () -> 1 } ^ {
        prot *Integer = 1
        @x = { return class::prot }
      }
    `)).toThrow(/^'class' in a class block: it names the class of an actor built by a class, and this one isn't$/);
  });

  it('in a singleton', () => {
    expect(() => compileTree(`
      s = actor { @x = { return class::a } }
    `)).toThrow(/^'class' in a singleton: it names the class of an actor built by a class, and this one isn't$/);
  });

  it('in the file', () => {
    expect(() => compileTree(`
      @x = { return class::a }
    `)).toThrow(/^'class' in this file: it names the class of an actor built by a class, and this one isn't$/);
  });

  it('a class with no class block, as a receiver', () => {
    expect(() => compileTree(`
      C = () -> *{ @r = { return class.a } }
    `)).toThrow(/^'class': 'C' has no class block, and nor do its parents, so there are no class members to reach$/);
  });

  // Declaring it is the keyword error (__tests__/syntax/keyword_names.test.js); a typed local
  // and setting it are refused here.
  it('is reserved as a typed local', () => {
    expect(() => compileTree(`
      @go = {
        class Integer = 1
        return 1
      }
    `)).toThrow(/^'class' is reserved: it names the class of the running actor, so it can't be declared or set \(line 3\)$/);
  });
});

// `x::class` is an actor's class; `class` is `self::class`. Only `self::class` for now.
describe('self::class — the same as class', () => {
  it("another actor's class isn't supported yet", () => {
    expect(() => compileTree(`
      C = () -> *{} ^ { @a *Integer = 1 }
      @go = {
        c = C()
        x Integer = c::class.a
        return x
      }
    `)).toThrow(/^'c::class' isn't supported yet: only 'self::class' \(or 'class'\), the class of the running actor \(line 5\)$/);
  });
});

describe('a class member reached by name — the update operator', () => {
  it('a class cell of a built-in scalar has no update: <- writes it', () => {
    expect(() => compileTree(`
      @N = actor {
        prot *Integer = 2
        new = (seed Integer) -> *{
          @bump! = { class::prot <| 7 }
        }
      }
    `)).toThrow("'prot <| …': 'prot' holds an Integer, which has no update; 'prot <- …' writes it");
  });
});

describe('class and :: — a class declared in the block — compile errors', () => {
  it('`A::B::k` from A\'s family: k is B\'s protected member', () => {
    expect(() => compileTree(`
      A = (s Integer) -> *{
        @f = { x Integer = A::B::k; return x }
      } ^ {
        B = (t Integer) -> *{} ^ { k = 3 }
      }
    `)).toThrow("'A::B::k' — a protected member of 'B' is reached only from its family: its actors and its subclasses' actors");
  });

  it('`A::B.k` on a protected k: `.` reaches public members', () => {
    expect(() => compileTree(`
      A = (s Integer) -> *{
        @f = { x Integer = A::B.k; return x }
      } ^ {
        B = (t Integer) -> *{} ^ { k = 3 }
      }
    `)).toThrow("No public member 'k' in 'A::B'");
  });

  it('`A::B::k` from outside A: A::B is A\'s protected member', () => {
    expect(() => compileTree(`
      A = (s Integer) -> *{} ^ {
        B = (t Integer) -> *{} ^ { k = 3 }
      }
      @go = { x Integer = A::B::k; return x }
    `)).toThrow("'A::B' — a protected member of 'A' is reached only from its family: its actors and its subclasses' actors");
  });
});
