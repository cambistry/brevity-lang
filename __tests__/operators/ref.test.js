import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Compilation checks
// ═══════════════════════════════════════════════════════════════════════════════

describe('ref — compiles', () => {
  it('single line typed with assignment', () => {
    expect(() => compileSource('a *Integer = 123\n')).not.toThrow();
    expect(() => compileSource('a *Text = "abc"\n')).not.toThrow();
    expect(() => compileSource('a *Boolean = true\n')).not.toThrow();
    expect(() => compileSource('a *List = []\n')).not.toThrow();
  });

  it('single line with actor cell construction', () => {
    expect(() => compileSource('a = *Integer(123)\n')).not.toThrow();
    expect(() => compileSource('a = *Text("abc")\n')).not.toThrow();
    expect(() => compileSource('a = *Boolean(true)\n')).not.toThrow();
    expect(() => compileSource('a = *List([])\n')).not.toThrow();
  });
});

describe('ref — runtime', () => {
  const script = String.raw`
    \ ref — declaration and put basics
      @declInt = { a *Integer = 0; return result: a }
      @declText = { a *Text = "hello"; return result: a }
      @putSimple = { a *Integer = 0; a <- 1; return result: a }
      @putMultiple = { a *Integer = 0; a <- 1; a <- 2; a <- 3; return result: a }
      @putExpr = { a *Integer = 10; a <- a + 5; return result: a }

    \ ref — inner scope reads and puts
      @readIf = () -->
        a *Integer = 42
        result Integer = if (true) a else 0
        return :result
      end @readIf

      @readFn = () -->
        a *Integer = 7
        fn = { a }
        result Integer = fn()
        return :result
      end @readFn

      @putIf = () -->
        a *Integer = 0
        if true
          a <- 1
        return result: a
      end @putIf

      @putFn = () -->
        a *Integer = 0
        fn! = { a <- 99 }
        fn!()
        return result: a
      end @putFn

      @putWhile = () -->
        counter *Integer = 0
        i *Integer = 3
        repeat while i > 0 {
          counter <- counter + 1
          i <- i - 1
        }
        return :counter
      end @putWhile

    \ ref — closure put and return value
      @closurePut = () -->
        a *Integer = 0
        fn! = {
          a <- a + 1
          return a
        }
        result Integer = fn!()
        return :result
      end @closurePut

      @closureReturnsCell = () -->
        a *Integer = 3
        fn = {
          return a
        }
        result Integer = fn()
        return :result
      end @closureReturnsCell

      @closureReturnsNamedCell = () -->
        a *Integer = 4
        fn = {
          return value: a
        }
        :value Integer = fn()
        return :value
      end @closureReturnsNamedCell

      @closureTwice = () -->
        a *Integer = 0
        fn! = { a <- a + 1 }
        fn!()
        fn!()
        return result: a
      end @closureTwice

      @closureAfterPut = () -->
        a *Integer = 0
        a <- 10
        fn = { a + 5 }
        result Integer = fn()
        return :result
      end @closureAfterPut

      @closureShared = () -->
        a *Integer = 0
        inc! = { a <- a + 1 }
        dec! = { a <- a - 1 }
        inc!()
        inc!()
        inc!()
        dec!()
        return result: a
      end @closureShared

    \ ref — pass by reference
      @passRef! = () -->
        a *Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(*a)
        return result: a
      end @passRef!

      @passRefExpr! = () -->
        a *Integer = 5
        add_ten! = (x *Integer) -> { x <- x + 10 }
        add_ten!(*a)
        return result: a
      end @passRefExpr!

      @passRefMulti! = () -->
        a *Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(*a)
        bump!(*a)
        bump!(*a)
        return result: a
      end @passRefMulti!

      @passRefExtra! = () -->
        a *Integer = 0
        add! = (x *Integer, n Integer) -> { x <- x + n }
        add!(*a, 7)
        return result: a
      end @passRefExtra!

      @passRefNamed! = () -->
        a *Integer = 0
        fn! = (named: *Integer) -> { named <- 1 }
        fn!(named: *a)
        return result: a
      end @passRefNamed!

    \ ref — public (@name *Type)
      @val *Integer = 0
      @name *Text = "hi"
      @flag *Boolean = false

    \ ref — public via in-script class
      C = () -> *{ @val *Integer = 0 }

      @readInitial = () -->
        c = C()
        v = c.val
        return result: v as Integer
      end @readInitial

      @writeThenRead = () -->
        c = C()
        c.val <- 42
        v = c.val
        return result: v as Integer
      end @writeThenRead

    \ ref — public refs initialized from class param
      C7 = (x: Integer) -> *{ @x *Integer = x }

      @fromParam = () -->
        c = C7(x: 100)
        v = c.x
        return result: v as Integer
      end @fromParam

      @overrideParam = () -->
        c = C7(x: 100)
        c.x <- 101
        v = c.x
        return result: v as Integer
      end @overrideParam

    \ ref — bare and @ namespaces are independent
    val8 *Integer = 11
    @val8 *Integer = 22
    @bumpBare. = { val8 <- val8 + 100 }

    \ ref — bare idents starting with __ are usable
    __foo *Integer = 42
    __bar *Text = "hi"
    @get = () -> :__foo as Integer, :__bar as Text
    @setFoo. = (n: Integer) -> { __foo <- n }
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Declaration, put basics
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — declaration and put basics — a *Integer = 0 declares and initialises', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'declInt', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } });
  });

  it('ref — declaration and put basics — a *Text = "hello" works with Text', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'declText', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });

  it('ref — declaration and put basics — a <- 1 updates the ref', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'putSimple', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } });
  });

  it('ref — declaration and put basics — multiple puts in sequence', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'putMultiple', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } });
  });

  it('ref — declaration and put basics — put with expression on RHS', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'putExpr', fr: 'c' } }, { output: { id: '6', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Inner scope reads and puts
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — inner scope reads and puts — if branch reads ref from outer scope', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'readIf', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } });
  });

  it('ref — inner scope reads and puts — function reads ref from outer scope', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'readFn', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } });
  });

  it('ref — inner scope reads and puts — if branch puts to outer ref', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'putIf', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } });
  });

  it('ref — inner scope reads and puts — function puts to outer ref', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'putFn', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Integer' }, re: { result: 99 }, to: 'c' } });
  });

  it('ref — inner scope reads and puts — while body puts to outer ref', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'putWhile', fr: 'c' } }, { output: { id: '5', 'ty': { counter: 'Integer' }, re: { counter: 3 }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Closure put and return value
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — closure put and return value — closure puts to outer ref and returns the new value', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'closurePut', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } });
  });

  it('ref — closure put and return value — closure returns an outer ref by name', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'closureReturnsCell', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } });
  });

  it('ref — closure put and return value — closure returns an outer ref under a key', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'closureReturnsNamedCell', fr: 'c' } }, { output: { id: '6', 'ty': { value: 'Integer' }, re: { value: 4 }, to: 'c' } });
  });

  it('ref — closure put and return value — closure called twice increments ref twice', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'closureTwice', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } });
  });

  it('ref — closure put and return value — closure reads ref after external put', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'closureAfterPut', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } });
  });

  it('ref — closure put and return value — two closures sharing the same ref see each others puts', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'closureShared', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Pass by reference
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — pass by reference — fn(ref x) x <- 1 mutates caller ref via *a', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'passRef!', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } });
  });

  it('ref — pass by reference — pass-by-ref with expression: x <- x + 10', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'passRefExpr!', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 15 }, to: 'c' } });
  });

  it('ref — pass by reference — pass-by-ref called multiple times', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'passRefMulti!', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } });
  });

  it('ref — pass by reference — pass-by-ref with additional positional args', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'passRefExtra!', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } });
  });

  it('ref — pass by reference — pass-by-ref with named argument', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'passRefNamed!', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Public refs: @name *Type = init  (auto get + set for base types)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — public (@name *Type) — get @val returns initial integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'c' } },
    );
  });

  it('ref — public (@name *Type) — get @name returns initial text', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'name', fr: 'c' } },
      { output: { id: '2', 'ty': 'Text', re: 'hi', to: 'c' } },
    );
  });

  it('ref — public (@name *Type) — get @flag returns initial boolean', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'flag', fr: 'c' } },
      { output: { id: '3', 'ty': 'Boolean', re: false, to: 'c' } },
    );
  });

  it('ref — public (@name *Type) — $set. :val then @val reflects new value', async () => {
    await expectBehavior(script,
      { input: { op: { '$set.': 7 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { input: { id: '1', op: 'val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 7, to: 'c' } },
    );
  });

  it('ref — public (@name *Type) — sequential $set. :val — last wins', async () => {
    await expectBehavior(script,
      { input: { op: { '$set.': 1 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { input: { op: { '$set.': 2 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { input: { op: { '$set.': 3 }, to: ':val', 'ty': 'Integer', fr: 'c' } },
      { input: { id: '1', op: 'val', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 3, to: 'c' } },
    );
  });

  it('ref — public (@name *Type) — $set. :name on text ref', async () => {
    await expectBehavior(script,
      { input: { op: { '$set.': 'bye' }, to: ':name', 'ty': 'Text', fr: 'c' } },
      { input: { id: '1', op: 'name', fr: 'c' } },
      { output: { id: '1', 'ty': 'Text', re: 'bye', to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Public refs via in-script class
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — public via in-script class — wrapper reads initial from child public ref', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'readInitial', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 0 }, to: 'c' } },
    );
  });

  it('ref — public via in-script class — wrapper writes via c.val <- n then reads', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'writeThenRead', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Public refs seeded from class param (override auto-accessor)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — public refs initialized from class param — reads ref seeded from named param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromParam', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 100 }, to: 'c' } },
    );
  });

  it('ref — public refs initialized from class param — writes to ref that was seeded from param', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'overrideParam', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 101 }, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Bare/protected ref `val` and public ref `@val` are independent storage slots
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — bare and @ namespaces are independent — bare val and @val coexist with independent values', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~val8' }, fr: 't' } },
      { output: { id: '1', ty: 'Integer', re: 11, to: 't' } },
      { input: { id: '2', test: { get: 'val8' }, fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 22, to: 't' } },
    );
  });

  it('ref — bare and @ namespaces are independent — mutating bare val does not change @val', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bumpBare.', fr: 'c' } },
      { input: { id: '2', test: { get: '~val8' }, fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 111, to: 't' } },
      { input: { id: '3', test: { get: 'val8' }, fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 22, to: 't' } },
    );
  });

  it('ref — bare and @ namespaces are independent — mutating @val via $set. :val does not change bare val', async () => {
    await expectBehavior(script,
      { input: { op: { '$set.': 99 }, to: ':val8', 'ty': 'Integer', fr: 'c' } },
      { input: { id: '2', test: { get: '~val8' }, fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 11, to: 't' } },
      { input: { id: '3', test: { get: 'val8' }, fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 99, to: 't' } },
    );
  });

  it('ref — bare and @ namespaces are independent — @val getter is independent of bare val', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'val8', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 22, to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // User identifiers starting with __ are valid bare/protected idents
  // ═══════════════════════════════════════════════════════════════════════════════

  it('ref — bare idents starting with __ are usable — __foo and __bar are readable as protected refs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', 'ty': { __foo: 'Integer', __bar: 'Text' }, re: { __foo: 42, __bar: 'hi' }, to: 'c' } },
    );
  });

  it('ref — bare idents starting with __ are usable — __foo is mutable via <-', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'setFoo.': { n: 7 } }, 'ty': { n: 'Integer' }, fr: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', 'ty': { __foo: 'Integer', __bar: 'Text' }, re: { __foo: 7, __bar: 'hi' }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('ref — compile errors', () => {
  it('rebinding with = → compile error', () => {
    expect(() => compileSource(`
      @test! = () -->
        a *Integer = 0
        a = 1
        return result: a
      end @test!
    `)).toThrow();
  });

  it('typed reassignment of ref → compile error', () => {
    expect(() => compileSource(`
      @test! = () -->
        a *Integer = 0
        a Integer = 1
        return result: a
      end @test!
    `)).toThrow();
  });

  it('put to non-ref → compile error', () => {
    expect(() => compileSource(`
      @test! = () -->
        a Integer = 0
        a <- 1
        return result: a
      end @test!
    `)).toThrow();
  });

  it('passing non-ref with * → compile error', () => {
    expect(() => compileSource(`
      @test! = () -->
        a Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(*a)
        return result: a
      end @test!
    `)).toThrow();
  });

  it('passing ref without * → compile error', () => {
    expect(() => compileSource(`
      @test! = () -->
        a *Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(a)
        return result: a
      end @test!
    `)).toThrow();
  });

  it('legacy &a for cell write-grant → compile error directs to *a', () => {
    expect(() => compileSource(`
      @test! = () -->
        a *Integer = 0
        fn! = (x *Integer) -> { x <- 1 }
        fn!(&a)
        return result: a
      end @test!
    `)).toThrow(/use '\*a'/);
  });

  it('literal-form name = *<literal> → parse error', () => {
    expect(() => compileSource('a = *5\n')).toThrow();
  });

  it('literal-form with as Type → parse error', () => {
    expect(() => compileSource('a = *5 as Integer\n')).toThrow();
  });
});
// ═══════════════════════════════════════════════════════════════════════════════
// Public refs — compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('ref — public refs compile errors', () => {
  it('duplicate public binding (@val ref + @val handler) → compile error', () => {
    expect(() => compileSource(`
      @val *Integer = 0
      @val = { return 1 }
    `)).toThrow();
  });

  it('two public refs with same name → compile error', () => {
    expect(() => compileSource(`
      @val *Integer = 0
      @val *Text = "x"
    `)).toThrow();
  });
});
// A file's cell is declared wherever it stands among the file's functions: with no first value, and
// typed as a List of functions.
describe('ref — a file cell after a function', () => {
  const script = `
    @first = { return 1 }
    n *Integer
    fs *List[() -> (Integer)] = [() -> 1, () -> 2]
    @set! = (k Integer) -> { n <- k }
    @get = { return n }
    @count = { return List.size(fs) }
  `;

  it('a cell with no first value, written and read; a List of functions held', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'set!': 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'count', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
