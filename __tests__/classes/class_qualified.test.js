import { compileSource, expectBehavior } from '../helpers.js';

// `class` and `::`. `class` is the class of the running actor. After a dot a member is
// public, written by its wire name, and reached by a message; after `::` it is
// protected, written bare as declared. `C.` and `C::` are the same by the class's name.
//
// Each form is read, written and called from the constructor block, a method and a
// closure in a method, in the nested and trailing forms, and from a subclass's actor.
// `C::name` reaches only the class's family: its actors and its subclasses' actors.
//
// See notes/class-scope-and-inheritance-2026-11-16.md.

const forms = `
  @N = actor {
    @pub *Integer = 1
    prot *Integer = 2
    @pubFn = () -> 10
    protFn = () -> 20

    new = (seed Integer) -> *{
      built Integer = class.pub + class::prot + class::protFn() + seed
      named Integer = @N.pub + @N::prot + @N::protFn()
      @built = { return built }
      @named = { return named }
      @read = {
        x Integer = class.pub + class::prot
        return x
      }
      @call = {
        x Integer = class.pubFn() + class::protFn()
        return x
      }
      @write! = {
        class.pub <- 3
        class::prot <- 4
      }
      @bump! = { class::prot <- 7 }
      @closure = {
        f = () -> class.pub + class::prot + class::protFn()
        x Integer = f()
        return x
      }
      @closureSet! = {
        f! = () -> { class::prot <- 6 }
        f!()
      }
      @again = {
        n = class(seed + 1)
        x Integer = n.built()
        return x
      }
    }
  }

  @R = (seed Integer) -> *{
    built Integer = class.pub + class::prot + class::protFn() + seed
    named Integer = @R.pub + @R::prot + @R::protFn()
    @built = { return built }
    @named = { return named }
    @read = {
      x Integer = class.pub + class::prot
      return x
    }
    @call = {
      x Integer = class.pubFn() + class::protFn()
      return x
    }
    @write! = {
      class.pub <- 3
      class::prot <- 4
    }
    @bump! = { class::prot <- 7 }
    @closure = {
      f = () -> class.pub + class::prot + class::protFn()
      x Integer = f()
      return x
    }
    @closureSet! = {
      f! = () -> { class::prot <- 6 }
      f!()
    }
    @again = {
      n = class(seed + 1)
      x Integer = n.built()
      return x
    }
  } ^ {
    @pub *Integer = 1
    prot *Integer = 2
    @pubFn = () -> 10
    protFn = () -> 20
  }

  @W! = (seed Integer) -> *{
    class::prot <- seed
    class.pub <- seed + 1
    @read = {
      x Integer = class::prot + class.pub
      return x
    }
  } ^ {
    @pub *Integer = 0
    prot *Integer = 0
  }
`;

describe('class and :: — nested and trailing', () => {
  it('nested: reads and calls from the constructor block', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'built', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 24, ty: 'Integer', to: 'c', fr: ':N:1' } },
      { input: { id: '3', op: 'named', to: ':N:1', fr: 'c' } },
      { output: { id: '3', re: 23, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('nested: reads and calls from a method', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'read', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':N:1' } },
      { input: { id: '3', op: 'call', to: ':N:1', fr: 'c' } },
      { output: { id: '3', re: 30, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('nested: writes from a method, and another actor sees them', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '2', re: '#<:N:2>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '3', op: 'write!', to: ':N:1', fr: 'c' } },
      { output: { id: '3', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N:1' } },
      { input: { id: '4', op: 'read', to: ':N:2', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c', fr: ':N:2' } },
      { input: { id: '5', op: 'bump!', to: ':N:2', fr: 'c' } },
      { output: { id: '5', re: '#<:N:2>', ty: ':N', to: 'c', fr: ':N:2' } },
      { input: { id: '6', op: 'read', to: ':N:1', fr: 'c' } },
      { output: { id: '6', re: 10, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('nested: reads, calls and writes from a closure in a method', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'closure', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 23, ty: 'Integer', to: 'c', fr: ':N:1' } },
      { input: { id: '3', op: 'closureSet!', to: ':N:1', fr: 'c' } },
      { output: { id: '3', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N:1' } },
      { input: { id: '4', op: 'read', to: ':N:1', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('nested: class(args) builds the class', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':N', fr: 'c' } },
      { output: { id: '1', re: '#<:N:1>', ty: ':N', to: 'c', fr: ':N' } },
      { input: { id: '2', op: 'again', to: ':N:1', fr: 'c' } },
      { output: { id: '2', re: 25, ty: 'Integer', to: 'c', fr: ':N:1' } },
    );
  });

  it('trailing: reads and calls from the constructor block', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: 'built', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 24, ty: 'Integer', to: 'c', fr: ':R:1' } },
      { input: { id: '3', op: 'named', to: ':R:1', fr: 'c' } },
      { output: { id: '3', re: 23, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('trailing: reads and calls from a method', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: 'read', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':R:1' } },
      { input: { id: '3', op: 'call', to: ':R:1', fr: 'c' } },
      { output: { id: '3', re: 30, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('trailing: writes from a method, and another actor sees them', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '2', re: '#<:R:2>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '3', op: 'write!', to: ':R:1', fr: 'c' } },
      { output: { id: '3', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R:1' } },
      { input: { id: '4', op: 'read', to: ':R:2', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c', fr: ':R:2' } },
      { input: { id: '5', op: 'bump!', to: ':R:2', fr: 'c' } },
      { output: { id: '5', re: '#<:R:2>', ty: ':R', to: 'c', fr: ':R:2' } },
      { input: { id: '6', op: 'read', to: ':R:1', fr: 'c' } },
      { output: { id: '6', re: 10, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('trailing: reads, calls and writes from a closure in a method', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: 'closure', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 23, ty: 'Integer', to: 'c', fr: ':R:1' } },
      { input: { id: '3', op: 'closureSet!', to: ':R:1', fr: 'c' } },
      { output: { id: '3', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R:1' } },
      { input: { id: '4', op: 'read', to: ':R:1', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('trailing: class(args) builds the class', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 1 }, ty: 'Integer', to: ':R', fr: 'c' } },
      { output: { id: '1', re: '#<:R:1>', ty: ':R', to: 'c', fr: ':R' } },
      { input: { id: '2', op: 'again', to: ':R:1', fr: 'c' } },
      { output: { id: '2', re: 25, ty: 'Integer', to: 'c', fr: ':R:1' } },
    );
  });

  it('writes from the constructor block, which makes the class `!`', async () => {
    await expectBehavior(forms,
      { input: { id: '1', op: { $new: 4 }, ty: 'Integer', to: ':W!', fr: 'c' } },
      { output: { id: '1', re: '#<:W!:1>', ty: ':W!', to: 'c', fr: ':W!' } },
      { input: { id: '2', op: 'read', to: ':W!:1', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c', fr: ':W!:1' } },
    );
  });
});

// Also the script of the self::class and class-in-the-block describes.
// `U` has no class block of its own, so it uses `T`'s: one cell, which `T::` and
// `class::` reach from `U`'s actors, and `T`'s actors see `U`'s writes.
const subclass = String.raw`
  @T = (seed Integer) -> *{
    @tProt = { return class::prot }
    @tPub = { return @T.pub }
    @tCall = {
      x Integer = class::protFn()
      return x
    }
  } ^ {
    @pub *Integer = 1
    prot *Integer = 2
    protFn = () -> 20
  }

  @U = @T ^ (seed Integer, u Integer) -> *{
    super(seed)
    first Integer = @T::prot + class.pub + u
    @first = { return first }
    @uProt = { return @T::prot }
    @uClass = {
      x Integer = class::prot + class.pub
      return x
    }
    @uCall = {
      x Integer = @T::protFn() + class::protFn()
      return x
    }
    @uSet! = { @T::prot <- u }
    @uClassSet! = { class::prot <- u + 1 }
    @uClosure = {
      f = () -> @T::prot + class::protFn()
      x Integer = f()
      return x
    }
  }

  \ self::class (describe 'self::class — the same as class').
  @S = (seed Integer) -> *{
    built Integer = self::class.pub + self::class::prot + seed
    @built = { return built }
    @write! = {
      self::class.pub <- 5
      self::class::prot <- 6
    }
    @read = {
      x Integer = self::class.pub + class::prot
      return x
    }
    @again = {
      n = self::class(seed + 1)
      x Integer = n.built()
      return x
    }
  } ^ {
    @pub *Integer = 1
    prot *Integer = 2
  }

  \ A class declared in a class block (describe 'a class declared in the block').
  A = (s Integer) -> *{
    @f = { x Integer = A::B.k; return x }
  } ^ {
    B = (t Integer) -> *{} ^ { @k = 3 }
  }
  @go = { a = A(1); x Integer = a.f(); return x }
`;

describe('class and :: — from a subclass\'s actor', () => {
  it('reads from the constructor block and a method', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: { $new: [1, 5] }, ty: ['Integer', 'Integer'], to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: 'first', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '3', op: 'uProt', to: ':U:1', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '4', op: 'uClass', to: ':U:1', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('calls, from a method and a closure in it', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: { $new: [1, 5] }, ty: ['Integer', 'Integer'], to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: 'uCall', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 40, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '3', op: 'uClosure', to: ':U:1', fr: 'c' } },
      { output: { id: '3', re: 22, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('the parent\'s methods, run by the subclass\'s actor', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: { $new: [1, 5] }, ty: ['Integer', 'Integer'], to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: 'tProt', to: ':U:1', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '3', op: 'tPub', to: ':U:1', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c', fr: ':U:1' } },
      { input: { id: '4', op: 'tCall', to: ':U:1', fr: 'c' } },
      { output: { id: '4', re: 20, ty: 'Integer', to: 'c', fr: ':U:1' } },
    );
  });

  it('writes the parent\'s cell, and the parent\'s actors see it', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: { $new: [1, 5] }, ty: ['Integer', 'Integer'], to: ':U', fr: 'c' } },
      { output: { id: '1', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U' } },
      { input: { id: '2', op: { $new: 1 }, ty: 'Integer', to: ':T', fr: 'c' } },
      { output: { id: '2', re: '#<:T:1>', ty: ':T', to: 'c', fr: ':T' } },
      { input: { id: '3', op: 'uSet!', to: ':U:1', fr: 'c' } },
      { output: { id: '3', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U:1' } },
      { input: { id: '4', op: 'tProt', to: ':T:1', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c', fr: ':T:1' } },
      { input: { id: '5', op: 'uClassSet!', to: ':U:1', fr: 'c' } },
      { output: { id: '5', re: '#<:U:1>', ty: ':U', to: 'c', fr: ':U:1' } },
      { input: { id: '6', op: 'tProt', to: ':T:1', fr: 'c' } },
      { output: { id: '6', re: 6, ty: 'Integer', to: 'c', fr: ':T:1' } },
    );
  });
});

describe('class and :: — only within the class\'s family', () => {
  it("a subclass with a class block of its own, which extends the parent's, reaches the parent's protected members", () => {
    expect(() => compileSource(`
      T = (s Integer) -> *{ @r = () -> 1 } ^ { prot *Integer = 1 }
      U = T ^ (u Integer) -> *{ super(u); @r2 = { return T::prot } } ^ { other *Integer = 1 }
    `)).not.toThrow();
  });
});

// `x::class` is an actor's class; `class` is `self::class`. Only `self::class` for now.
describe('self::class — the same as class', () => {
  it('reads, writes and constructs through self::class', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: { $new: 10 }, ty: 'Integer', to: ':S', fr: 'c' } },
      { output: { id: '1', re: '#<:S:1>', ty: ':S', to: 'c', fr: ':S' } },
      { input: { id: '2', op: 'built', to: ':S:1', fr: 'c' } },
      { output: { id: '2', re: 13, ty: 'Integer', to: 'c', fr: ':S:1' } },
      { input: { id: '3', op: 'write!', to: ':S:1', fr: 'c' } },
      { output: { id: '3', re: '#<:S:1>', ty: ':S', to: 'c', fr: ':S:1' } },
      { input: { id: '4', op: 'read', to: ':S:1', fr: 'c' } },
      { output: { id: '4', re: 11, ty: 'Integer', to: 'c', fr: ':S:1' } },
      { input: { id: '5', op: 'again', to: ':S:1', fr: 'c' } },
      { output: { id: '5', re: 22, ty: 'Integer', to: 'c', fr: ':S:1' } },
    );
  });
});

// A class declared in a class block is a protected member of it: `A::B` from A's family.
// What follows is B's: `.k` reaches B's public members; `::k` is B's protected one,
// which only B's family reaches, and A isn't it.
describe('class and :: — a class declared in the block', () => {
  it('`A::B.k` reads B\'s public member from A\'s family', async () => {
    await expectBehavior(subclass,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});

