import { compileTree } from '../helpers.js';

describe('a reply\'s value nothing types', () => {
  it('a call of a function that may reply more than one value, bound to one, is refused', () => {
    expect(() => compileTree(`
      f = (x Integer) -> {
        if x > 0 { return x }
        return x, x
      }
      @a = (x Integer) -> {
        a Integer = f(x)
        return a
      }
    `)).toThrow("'f()' replies 1 or 2 values, and this takes one value");
  });

  it('is refused, a positional one', () => {
    expect(() => compileTree(`
      g *Function = (x Integer) -> x + 1
      @go = { return g(1), 2 }
    `)).toThrow("A reply's value has no type: nothing gives one (line 3). Write it: 'v T = …', then reply v");
  });

  it('is refused, a named one', () => {
    expect(() => compileTree(`
      g *Function = (x Integer) -> x + 1
      @go = { return r: g(1) }
    `)).toThrow("A reply's 'r' has no type: nothing gives one (line 3). Write it: 'v T = …', then reply v");
  });
});

describe('a bind of a value nothing types', () => {
  it('is refused, of arithmetic on a lambda\'s reply', () => {
    expect(() => compileTree(`
      @u = (n Integer) -> {
        f = (x Anything) -> x
        r = f(n) + 1
        return :r
      }
    `)).toThrow(/'r' needs a type/);
  });

  it('is refused, of a call replying arithmetic on an `Anything` param', () => {
    expect(() => compileTree(`
      inc = (x Anything) -> x + 1
      @u = (n Integer) -> {
        r = inc(n)
        return :r
      }
    `)).toThrow(/'r' needs a type/);
  });

  it('is refused, of arithmetic on an `Anything` param in a lambda', () => {
    expect(() => compileTree(`
      @u = (n Integer) -> {
        f = (a Anything) -> { x = a * 2; x }
        r Integer = f(n)
        return :r
      }
    `)).toThrow(/'x' needs a type/);
  });
});
