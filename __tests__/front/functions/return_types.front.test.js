import { compileTree } from '../helpers.js';

describe('a return type in the header — compile errors', () => {
  it('a tail of another type', () => {
    expect(() => compileTree(`
      @f = (k Integer) : Text -> { k }
    `)).toThrow("'@f' declares 'Text', and a path returns Integer (line 2)");
  });

  it('a return of another type', () => {
    expect(() => compileTree(`
      @f = (k Integer) : Integer -> {
        if (k > 1) { return "x" }
        k
      }
    `)).toThrow("'@f' declares 'Integer', and a path returns Text (line 3)");
  });

  it('a lambda\'s value of another type', () => {
    expect(() => compileTree(`
      @f = {
        g = (x Integer) : Text -> x + 1
        return 1
      }
    `)).toThrow("This function declares 'Text', and a path returns Integer");
  });

  // A writer with no return type replies self, an actor, which no scalar is.
  it("a writer's self, returned", () => {
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : Integer -> { return bump!(1) }
      @h! = { return f!() }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor (line 4)");
  });

  it("a writer's self, returned by a local function", () => {
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      @h! = {
        g! = () : Integer | null -> { return bump!(1) }
        return g!()
      }
    `)).toThrow("This function declares 'Integer | null', and a path returns Actor");
  });

  it("a writer's self, returned by a class's handler", () => {
    expect(() => compileTree(`
      K = () -> *{
        d *Integer = 0
        w! = () -> { d <- 1 }
        @k! = () : Text -> { return w!() }
      }
      @h = { return 1 }
    `)).toThrow("'@k!' declares 'Text', and a path returns Actor");
  });

  it("a writer's self, a braced body's tail", () => {
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : Integer -> { bump!(1) }
      @h! = { return f!() }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor (line 4)");
  });

  it("a writer's self, one branch of an if", () => {
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = (x Integer) : Integer -> { return if (x > 0) bump!(x) else 0 }
      @h! = { return f!(1) }
    `)).toThrow("'f!' declares 'Integer', and a path returns Actor | Integer (line 4)");
  });

  it("a writer's self, a tuple's element", () => {
    expect(() => compileTree(`
      c *Integer = 0
      bump! = (x Integer) -> { c <- x }
      f! = () : (Integer, Integer) -> { return (bump!(1), 2) }
      @h! = { return ...f!() }
    `)).toThrow("'f!' declares '(Integer, Integer)', and a path returns (Actor, Integer) (line 4)");
  });

  it('a silent function takes none', () => {
    expect(() => compileTree(`
      t *Integer = 0
      log. = (k Integer) : Integer -> { t <- k }
      @f = () -> 1
    `)).toThrow("'log.' is silent: it sends no reply, so it takes no return type");
  });

  it('a bare return in a typed `!` function', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @f! = (k Integer) : Integer -> {
        if (k > 1) { return }
        n <- k
        n
      }
    `)).toThrow("'@f!' declares its return type, so a bare 'return' (self) can't end it: write 'return' with the value");
  });
});
