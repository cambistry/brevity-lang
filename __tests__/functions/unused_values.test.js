import { compileSource } from '../helpers.js';

// A value standing as a statement, where nothing takes it, does nothing, so it's refused: a
// literal, a name, a function written out, and lists, texts, operators and types' constructions
// made of them. Before a body's last line (that line is its reply), anywhere in a silent
// function, in an actor's own block, and as a branch's value of an `if` standing as a
// statement. A call is a statement, run for its effect
// (notes/writes-are-one-way-2026-12-07.md).

describe('a value nothing uses', () => {
  it('is refused before a body\'s last line', () => {
    expect(() => compileSource(`
      k Integer = 1
      @g = {
        k + 2
        4
      }
    `)).toThrow("'k + 2' is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });

  it('is refused as a name before a body\'s last line', () => {
    expect(() => compileSource(`
      k Integer = 1
      @g = {
        k
        4
      }
    `)).toThrow("'k' is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });

  it('is refused as a function written out, which nothing runs', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @f! = (n Integer) -> {
        { c <- n }
        return c
      }
    `)).toThrow("'{ … }', a function, is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });

  it('is refused in parens before a body\'s last line', () => {
    expect(() => compileSource(`
      @g = (n Integer) -> {
        (n + 1)
        n
      }
    `)).toThrow("'( … )' is a value, and nothing uses it: bind it, return it, or remove it");
  });

  it('is refused as a write in parens before a body\'s last line', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @f! = (n Integer) -> {
        (c <- n)
        return c
      }
    `)).toThrow("'(c <- …)' is a value, and nothing uses it: write 'c <- …' to send the write, or 'c <-- …' to wait for it");
  });

  it('is refused at the end of a silent function, whose last line is no reply', () => {
    expect(() => compileSource(`
      k Integer = 1
      @s. = {
        k
      }
    `)).toThrow("'k' is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });

  it('is refused in a class\'s block', () => {
    expect(() => compileSource(`
      C = () -> *{
        n *Integer = 0
        "hello"
      }
      c = C()
      @g = 1
    `)).toThrow(`'"hello"' is a value, and nothing uses it: bind it, return it, or remove it (line 4)`);
  });

  it('is refused at a file\'s level', () => {
    expect(() => compileSource(`
      f -> true
      @g = () -> 1
    `)).toThrow("'{ … }', a function, is a value, and nothing uses it: bind it, return it, or remove it (line 2)");
  });

  it('is refused as a type\'s construction before a body\'s last line', () => {
    expect(() => compileSource(`
      term T(a: Integer)
      @g = {
        T(a: 1)
        2
      }
    `)).toThrow("'T(a: 1)' is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });

  it('is refused as a branch\'s value of an `if` standing as a statement', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        if (k == 1) 5 else 6
        return 2
      }
    `)).toThrow("'5' is a value, and nothing uses it: bind it, return it, or remove it (line 3)");
  });

  it('is refused in a nested `if` standing as a statement', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        if k == 2 {
          if (k == 3) 6 else 7
        } else if k == 4 { 8 }
        return 2
      }
    `)).toThrow("'6' is a value, and nothing uses it: bind it, return it, or remove it (line 4)");
  });
});

describe('a value something uses', () => {
  it('compiles as a body\'s last line, a type\'s construction included', () => {
    expect(() => compileSource(`
      term T(a: Integer)
      make = (x Integer) -> {
        y Integer = x + 1
        T(a: y)
      }
      @g = {
        t T = make(1)
        T(a: t.a)
      }
    `)).not.toThrow();
  });

  it('compiles as the values of an `if` that is the reply, bound or returned', () => {
    expect(() => compileSource(`
      @tail = (k Integer) -> {
        if (k == 1) 5 else 6
      }
      @bound = (k Integer) -> {
        x Integer = if (k == 1) 5 else 6
        return x
      }
      @returned = (k Integer) -> {
        return if (k == 1) (if (k == 2) 5 else 6) else 7
      }
    `)).not.toThrow();
  });

  it('compiles as a write in parens on a body\'s last line, its reply', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @f! = (n Integer) : Integer -> {
        (c <- n)
      }
    `)).not.toThrow();
  });

  it('compiles as a call mid-body, run for its effect', () => {
    expect(() => compileSource(`
      c *Integer = 0
      @bump! = { c <- c + 1 }
      @g! = {
        @bump!()
        return c
      }
    `)).not.toThrow();
  });
});
