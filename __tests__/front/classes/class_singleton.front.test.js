import { compileTree } from '../helpers.js';

describe('trailing class members', () => {
  it('a protected cell isn\'t reached through the class', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ n Integer = C.hidden } ^ { hidden *Integer = 40 }
    `)).toThrow(/^No public member 'hidden' in 'C'$/);
  });
});

describe('class members as a ^ layer', () => {
  it('`actor` begins a definition only: not after ^', () => {
    expect(() => compileTree(`
      T = () -> *{ @v = { return 1 } } ^ actor { @c = { return 2 } }
    `)).toThrow();
  });

  it('a class has one singleton layer', () => {
    expect(() => compileTree(`
      T = actor { @a = { return 1 } } ^ *{ @v = { return 1 } } ^ { @c = { return 2 } }
    `)).toThrow("In 'T', a class has one singleton layer");
  });

  it('a class has one constructor layer', () => {
    expect(() => compileTree(`
      T = () -> *{ @v = { return 1 } } ^ *{ @w = { return 2 } }
    `)).toThrow("In 'T', a class has one constructor layer");
  });

  it('a parent isn\'t layered over a singleton head', () => {
    expect(() => compileTree(`
      A = () -> *{ @v = { return 1 } }
      T = actor { @c = { return 2 } } ^ A
    `)).toThrow("In 'T', a parent class comes before the constructor and singleton layers");
  });
});

describe('class members — lineal singleton forms', () => {
  it('`**` is no singleton', () => {
    expect(() => compileTree(`
      C = **
        count *Integer = 0

      @go = () -> 1
    `)).toThrow();
  });
});

describe('class members — scope errors', () => {
  it('a trailing constructor can\'t name a member bare', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ n Integer = count } ^ { count *Integer = 3 }
      @go = () -> 1
    `)).toThrow(/^'count' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });
});

describe('class members — ordering', () => {
  it('nested: built in the class block above a cell its constructor reads is an error', () => {
    expect(() => compileTree(`
      C = actor {
        origin = new(0)
        count *Integer = 0
        new = (seed Integer) -> *{ n Integer = count + seed }
      }
    `)).toThrow(/'C' is built in its class block \(by 'origin'\) above 'count', which its constructor reads/);
  });

  it('trailing: built in the class block when its constructor reaches the class is an error', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ n Integer = C.count } ^ {
        @count *Integer = 0
        origin = C(1)
      }
    `)).toThrow(/'C' is built in its class block \(by 'origin'\), and its constructor reaches the class/);
  });

  it('built above its class block is an error', () => {
    expect(() => compileTree(`
      c = C(1)
      C = actor {
        count *Integer = 0
        new = (seed Integer) -> *{ n Integer = count + seed }
      }
    `)).toThrow(/'C' is built \(by 'c'\) above its class block/);
  });
});

describe('`new` is reserved', () => {
  it('can\'t be a cell', () => {
    expect(() => compileTree(`
      C = actor {
        new = 5
      }
    `)).toThrow("'new' is a keyword and can't name a cell; use '@new' or '#new' (line 3)");
  });

  it('can\'t be a class outside a singleton', () => {
    expect(() => compileTree(`
      A = () -> *{
        new = (seed Integer) -> *{ }
      }
    `)).toThrow(/'new' makes a singleton a class/);
  });

  it('`new(…)` outside a singleton with one is an error', () => {
    expect(() => compileTree(`
      @go = { c = new(1) }
    `)).toThrow(/'new\(…\)' builds the class of the singleton it's in/);
  });

  it('can\'t be a local', () => {
    expect(() => compileTree(`
      @go = {
        new Integer = 1
        return new
      }
    `)).toThrow(/new/);
  });
});
