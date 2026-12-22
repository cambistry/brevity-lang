import { expectBehavior, compileSource } from '../helpers.js';

// A function's return type in its header, after its params: `(…) : T`
// (notes/return-types-in-the-header-2026-11-25.md). Every return point gives a T, the tail
// included, and replies tagged with it. A `!` function with a type returns its value, not self.
describe('a return type in the header', () => {
  const script = `
    n *Integer = 0
    @bump! = (k Integer) : Integer -> { n <- n + k; n }
    @capped! = (k Integer) : Integer -> {
      if (k > 5) { return 0 }
      n <- k
      n
    }
    @ack = (m Text) : (ack: Text) -> { return ack: "#{m}!" }
    @viaLambda = {
      g = (x Integer) : Integer -> x + 1
      r Integer = g(1)
      return r
    }
    @me! = () : self -> { n <- 7 }
  `;

  it('a `!` function replies its tail, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'bump!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a `!` function replies an early return, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'capped!': 9 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'capped!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ack: 'hi' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: { ack: 'hi!' }, ty: { ack: 'Text' }, to: 'c' } },
    );
  });

  it('a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaLambda', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('`: self` returns the receiver', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'me!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });
});

describe('a return type in the header — compile errors', () => {
  it('a tail of another type', () => {
    expect(() => compileSource(`
      @f = (k Integer) : Text -> { k }
    `)).toThrow("'@f' declares 'Text', and a path returns Integer (line 2)");
  });

  it('a return of another type', () => {
    expect(() => compileSource(`
      @f = (k Integer) : Integer -> {
        if (k > 1) { return "x" }
        k
      }
    `)).toThrow("'@f' declares 'Integer', and a path returns Text (line 3)");
  });

  it('a lambda\'s value of another type', () => {
    expect(() => compileSource(`
      @f = {
        g = (x Integer) : Text -> x + 1
        return 1
      }
    `)).toThrow("This function declares 'Text', and a path returns Integer");
  });

  // A writer with no return type replies self, an actor, which no scalar is.
  it("a writer's self, returned", () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : Integer -> { return bump!(1) }
      @h! = { return f!() }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor (line 4)");
  });

  it("a writer's self, returned by a local function", () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      @h! = {
        g! = () : Integer | null -> { return bump!(1) }
        return g!()
      }
    `)).toThrow("This function declares 'Integer | null', and a path returns Actor");
  });

  it("a writer's self, returned by a class's handler", () => {
    expect(() => compileSource(`
      K = () -> *{
        d *Integer = 0
        w! = () -> { d <- 1 }
        @k! = () : Text -> { return w!() }
      }
      @h = { return 1 }
    `)).toThrow("'@k!' declares 'Text', and a path returns Actor");
  });

  it("a writer's self, a braced body's tail", () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : Integer -> { bump!(1) }
      @h! = { return f!() }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor (line 4)");
  });

  it("a writer's self, one branch of an if", () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = (x Integer) : Integer -> { return if (x > 0) bump!(x) else 0 }
      @h! = { return f!(1) }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor | Integer (line 4)");
  });

  it("a writer's self, a tuple's element", () => {
    expect(() => compileSource(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : (Integer, Integer) -> { return (bump!(1), 2) }
      @h! = { return f!() }
    `)).toThrow("'f!' declares '(Integer, Integer)', and a path returns (Actor, Integer) (line 4)");
  });

  it('a silent function takes none', () => {
    expect(() => compileSource(`
      t *Integer = 0
      log. = (k Integer) : Integer -> { t <- k }
      @f = () -> 1
    `)).toThrow("'log.' is silent: it sends no reply, so it takes no return type");
  });

  it('a bare return in a typed `!` function', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f! = (k Integer) : Integer -> {
        if (k > 1) { return }
        n <- k
        n
      }
    `)).toThrow("'@f!' declares its return type, so a bare 'return' (self) can't end it: write 'return' with the value");
  });
});
