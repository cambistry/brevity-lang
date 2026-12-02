import { compileSource } from '../helpers.js';

// The compiler's warnings: what compiles but is likely a mistake. The caller passes a
// list, `compile(ast, { warnings })`, and each is pushed onto it as `{ message, line }`.
// A warning never stops a compile.

describe('compiler warnings', () => {
  it('a `!` whose name rests only on a `~>` call', () => {
    const warnings = [];
    compileSource(`
      use Svc = "./svc" as *() -> { guess () ~> (n: Integer) }
      s = Svc()
      @poke! = {
        :n Integer = s.guess()
        return self
      }
    `, { warnings });
    expect(warnings).toEqual([
      { message: "'@poke!' writes nothing itself: its '!' rests only on a call through '~>', which might not write", line: 5 },
    ]);
  });

  it('a `!` that returns its receiver\'s class but not the receiver', () => {
    const warnings = [];
    compileSource(`
      Node = *{
        kids *Integer = 0
        @add_child! = (c Node) -> {
          kids <- kids + 1
          return c
        }
      }
      @go = 1
    `, { warnings });
    expect(warnings).toEqual([
      { message: "'@add_child!' returns a Node that isn't its receiver, so a chain on it acts on the one it returns: return self, or give it a name that says it returns another (as 'new_child!' would)", line: 6 },
    ]);
  });

  it('none for code that writes, or returns its receiver', () => {
    const warnings = [];
    compileSource(`
      use Svc = "./svc" as *() -> { guess () ~> (n: Integer) }
      s = Svc()
      c *Integer = 0
      @poke! = {
        :n Integer = s.guess()
        c <- n
      }
      Node = *{
        kids *Integer = 0
        @grow! = {
          kids <- kids + 1
          return self
        }
      }
    `, { warnings });
    expect(warnings).toEqual([]);
  });

  // A value standing as a statement where nothing takes it does nothing. Effect-free
  // ones warn: a literal, a name, and lists, texts and operators made of them.
  it('a pure value before a body\'s last line', () => {
    const warnings = [];
    compileSource(`
      k Integer = 1
      @g = {
        1 + 2
        "x#{k}"
        k
        [1, k]
        4
      }
    `, { warnings });
    const message = 'a value here does nothing: bind it, return it, or remove it';
    expect(warnings).toEqual([
      { message, line: 4 },
      { message, line: 5 },
      { message, line: 6 },
      { message, line: 7 },
    ]);
  });

  it('a pure value at the end of a silent function, whose last line is no reply', () => {
    const warnings = [];
    compileSource(`
      k Integer = 1
      @s. = {
        k
      }
    `, { warnings });
    expect(warnings).toEqual([
      { message: 'a value here does nothing: bind it, return it, or remove it', line: 4 },
    ]);
  });

  it('a pure value in a class\'s block', () => {
    const warnings = [];
    compileSource(`
      C = *{
        n *Integer = 0
        "hello"
      }
      c = C()
      @g = 1
    `, { warnings });
    expect(warnings).toEqual([
      { message: 'a value here does nothing: bind it, return it, or remove it', line: 4 },
    ]);
  });

  it('none for a body\'s last value, a type\'s construction included', () => {
    const warnings = [];
    compileSource(`
      type T(a: Integer)
      make = (x Integer) -> {
        y Integer = x + 1
        T(a: y)
      }
      @g = {
        t T = make(1)
        T(a: t.a)
      }
    `, { warnings });
    expect(warnings).toEqual([]);
  });

  it('a type\'s construction before a body\'s last line', () => {
    const warnings = [];
    compileSource(`
      type T(a: Integer)
      @g = {
        T(a: 1)
        2
      }
    `, { warnings });
    expect(warnings).toEqual([
      { message: 'a value here does nothing: bind it, return it, or remove it', line: 4 },
    ]);
  });

  it('an `if` standing as a statement: each branch\'s last value, nested `if`s too', () => {
    const warnings = [];
    compileSource(`
      type T(a: Integer)
      @g = (k Integer) -> {
        if k == 1 { 5 } else { T(a: 2) }
        if k == 2 {
          if k == 3 { 6 } else { 7 }
        } else if k == 4 { 8 }
        return 2
      }
    `, { warnings });
    const message = 'a value here does nothing: bind it, return it, or remove it';
    expect(warnings).toEqual([
      { message, line: 4 },
      { message, line: 4 },
      { message, line: 6 },
      { message, line: 6 },
      { message, line: 7 },
    ]);
  });

  it('none for the values of an `if` that is the reply, bound or returned', () => {
    const warnings = [];
    compileSource(`
      @tail = (k Integer) -> {
        if k == 1 { 5 } else { 6 }
      }
      @bound = (k Integer) -> {
        x Integer = if k == 1 { 5 } else { 6 }
        return x
      }
      @returned = (k Integer) -> {
        return if k == 1 {
          if k == 2 { 5 } else { 6 }
        } else { 7 }
      }
    `, { warnings });
    expect(warnings).toEqual([]);
  });

  it('none for a call mid-body, run for its effect, or for the reply', () => {
    const warnings = [];
    compileSource(`
      c *Integer = 0
      @bump! = { c <- c + 1 }
      @g! = {
        @bump!()
        return c
      }
    `, { warnings });
    expect(warnings).toEqual([]);
  });
});
