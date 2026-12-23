import { compileTree } from '../helpers.js';

// Every value is typed, so a bind's check judges each one: a value that mentions a call, a name
// a destructure gave. A slot written `Anything` destructures as any typed slot does.
describe('a bind checked against its value\'s type', () => {
  it('a reduce\'s value', () => {
    expect(() => compileTree(`
      @go = {
        xs List[Integer] = [1, 2]
        t Text = reduce 0, xs, (a Integer, x Integer) -> a + x
        t
      }
    `)).toThrow("Cannot bind 't Text' to a value that is Integer");
  });

  it('a name a destructure of an own call gave', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, "x" }
      @go = {
        a, b = pair()
        t Text = a
        t
      }
    `)).toThrow("Cannot bind 't Text' to 'a', which is Integer");
  });

  it('a name a destructure written typed gave', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, "x" }
      @go = {
        a Integer, b Text = pair()
        t Text = a
        t
      }
    `)).toThrow("Cannot bind 't Text' to 'a', which is Integer");
  });

  it('a name a destructure of an instance\'s call gave', () => {
    expect(() => compileTree(`
      Box = () -> *{ @pair = { return 1, "x" } }
      bx = Box()
      @go = {
        a, b = bx.pair()
        t Text = a
        t
      }
    `)).toThrow("Cannot bind 't Text' to 'a', which is Integer");
  });

  it('a value reading a name a destructure gave', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, "x" }
      @go = {
        a, b = pair()
        t Text = a + 1
        t
      }
    `)).toThrow("Cannot bind 't Text' to a value that is Integer");
  });

  it('a name a destructure gave, read in a block', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, "x" }
      @go = (c Boolean) -> {
        a, b = pair()
        if c {
          t Text = a
          return t
        }
        "n"
      }
    `)).toThrow("Cannot bind 't Text' to 'a', which is Integer");
  });

  it('a name a destructure gave, captured by a lambda', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, "x" }
      @go = {
        a, b = pair()
        g = () -> {
          t Text = a
          return t
        }
        g()
      }
    `)).toThrow("Cannot bind 't Text' to 'a', which is Integer");
  });
});
