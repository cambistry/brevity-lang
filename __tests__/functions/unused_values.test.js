import { compileSource } from '../helpers.js';

// A value standing as a statement, where nothing takes it, does nothing, so it's refused: a
// literal, a name, a function written out, and lists, texts, operators and types' constructions
// made of them. Before a body's last line (that line is its reply), anywhere in a silent
// function, in an actor's own block, and as a branch's value of an `if` standing as a
// statement. A call is a statement, run for its effect
// (notes/writes-are-one-way-2026-12-07.md).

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
