import { compileTree } from '../helpers.js';

describe('a lambda that writes, in a read-only slot', () => {
  it('a cell\'s first value', () => {
    expect(() => compileTree(`
      c *Integer = 0
      cr *() -> (Integer) = () -> {
        c <- 1
        return 2
      }
    `)).toThrow("'cr' takes a read-only function here, but this one writes (c <- …). Its type would need '=>'");
  });

  it('a cell set', () => {
    expect(() => compileTree(`
      c *Integer = 0
      cr *() -> (Integer) = () -> 2
      @h! = {
        cr <- () -> {
          c <- 1
          return 2
        }
      }
    `)).toThrow("'cr' takes a read-only function here, but this one writes (c <- …). Its type would need '=>'");
  });

  it('a typed bind', () => {
    expect(() => compileTree(`
      c *Integer = 0
      @h! = {
        f! () -> (Integer) = () -> {
          c <- 1
          return 2
        }
        return f!()
      }
    `)).toThrow("'f!' takes a read-only function here, but this one writes (c <- …). Its type would need '=>'");
  });

  // A name holding a writing function, given bare, as `&k` of a `=>` param is.
  it('a writing cell, given to a read-only param', () => {
    expect(() => compileTree(`
      c *Integer = 0
      cw *() => (Integer) = () -> {
        c <- c + 1
        return c
      }
      ar = (k () -> (Integer)) : Integer -> k()
      @hidden = { return ar(cw) }
    `)).toThrow("'ar' takes a read-only function here, but 'cw' writes. Its param type would need '=>'");
  });

  it('a writing cell, set into a read-only one', () => {
    expect(() => compileTree(`
      c *Integer = 0
      cw *() => (Integer) = () -> 2
      cr *() -> (Integer) = () -> 1
      @h! = {
        cr <- cw
        return 1
      }
    `)).toThrow("'cr' takes a read-only function here, but 'cw' writes. Its type would need '=>'");
  });

  it('a writing param, set into a read-only cell', () => {
    expect(() => compileTree(`
      cr *() -> (Integer) = () -> 1
      @h! = (k () => (Integer)) -> {
        cr <- k
        return 1
      }
    `)).toThrow("'cr' takes a read-only function here, but 'k' writes. Its type would need '=>'");
  });
});

describe('a writing function slot\'s rules', () => {
  it('a call through a writing cell writes', () => {
    expect(() => compileTree(`
      cw *() => (Integer) = () -> 2
      @h = { cw() }
    `)).toThrow("'@h' writes (cw(…)), so it must be named '@h!' or '@h.'");
  });

  it('a lambda in a cell typed to reply a value returns one', () => {
    expect(() => compileTree(`
      c *Integer = 0
      cw *() => (Integer) = () -> {
        c <- 1
      }
    `)).toThrow("'cw' takes a function that returns a value here ('=> (Integer)'), but this one falls off the end, which returns self — write 'return' with the value");
  });
});
