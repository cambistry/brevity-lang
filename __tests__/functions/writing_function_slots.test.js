import { expectBehavior, compileSource } from '../helpers.js';

// A slot of a function type takes a lambda by what its body does, whatever its arrow: a `=>` slot
// (a cell, a param, a typed bind) one that writes, or one that doesn't; a `->` slot only one that
// doesn't. A call through a `=>` cell writes.
describe('a lambda in a slot of a writing function type', () => {
  const script = `
    c *Integer = 0
    cw *() => (Integer) = () -> {
      c <- c + 1
      return c * 10
    }
    cq *() => (Integer) = () -> 7
    cr *() -> (Integer) = () -> c
    fileBound! () => (Integer) = () -> {
      c <- 6
      return c
    }
    @called! = { return cw(), cw(), cr() }
    @reader! = { return cq() }
    @setAgain! = {
      cw <- () -> {
        c <- 100
        return c + 1
      }
      return cw(), cr()
    }
    @bound! = {
      f! () => (Integer) = () -> {
        c <- 5
        return c
      }
      return f!()
    }
    @fileBound! = { return fileBound!() }
  `;

  it('called through a cell, writing and reading, the cell set again, and bound typed, in a body and at file level', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called!', fr: 'c' } },
      { output: { id: '1', re: [10, 20, 2], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'reader!', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'setAgain!', fr: 'c' } },
      { output: { id: '3', re: [101, 100], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'bound!', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'fileBound!', fr: 'c' } },
      { output: { id: '5', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a lambda that writes, in a read-only slot', () => {
  it('a cell\'s first value', () => {
    expect(() => compileSource(`
      c *Integer = 0
      cr *() -> (Integer) = () -> {
        c <- 1
        return 2
      }
    `)).toThrow("'cr' takes a read-only function here, but this one writes (c <- …). Its type would need '=>'");
  });

  it('a cell set', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      cw *() => (Integer) = () -> 2
      @h = { cw() }
    `)).toThrow("'@h' writes (cw(…)), so it must be named '@h!' or '@h.'");
  });

  it('a lambda in a cell typed to reply a value returns one', () => {
    expect(() => compileSource(`
      c *Integer = 0
      cw *() => (Integer) = () -> {
        c <- 1
      }
    `)).toThrow("'cw' takes a function that returns a value here ('=> (Integer)'), but this one falls off the end, which returns self — write 'return' with the value");
  });
});
