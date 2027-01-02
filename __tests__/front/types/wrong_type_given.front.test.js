import { compileTree } from '../helpers.js';

// A service's call is judged by its document wherever it stands, a builtin's typed param refuses a
// union with a member it doesn't take, a field set is judged as a cell's write, and only a function
// is called.
describe("a service's call, by its document — compile errors", () => {
  const E = 'use E = "./e" as { echo (Text) -> (Text) }';

  it('an arg of the wrong type: the reply, a lambda, a branch, a literal', () => {
    for (const fn of [
      '@service = (k Integer) -> E.echo(k)',
      '@service = (k Integer) -> { return E.echo(k) }',
      '@service = (k Integer) -> {\n        g = () -> E.echo(k)\n        return g()\n      }',
      '@service = (k Integer, c Boolean) -> if (c) E.echo(k) else "x"',
    ]) expect(() => compileTree(`
      ${E}
      ${fn}
    `)).toThrow("'E.echo()' arguments don't match any signature: (Text). positional arg 1: expected Text, got Integer");
    expect(() => compileTree(`
      ${E}
      @service = () -> E.echo(5)
    `)).toThrow('positional arg 1: expected Text, got Integer');
  });

  it("a named arg it has no param for, or of the wrong type; a spread's part", () => {
    expect(() => compileTree(`
      ${E}
      @byName = () -> E.echo(t: "a")
    `)).toThrow("'E.echo()' arguments don't match any signature: (Text). expected 1 positional arg(s), got 0");
    expect(() => compileTree(`
      ${E}
      @extra = () -> E.echo("a", k: 2)
    `)).toThrow("'E.echo()' arguments don't match any signature: (Text). unexpected: k");
    expect(() => compileTree(`
      use S = "./s" as { h (Integer) -> (Integer) }
      two = () -> { return 1, k: 2 }
      @r = () -> S.h(...two())
    `)).toThrow("'S.h()' arguments don't match any signature: (Integer). unexpected: k");
    expect(() => compileTree(`
      use S = "./s" as { h (by: Integer) -> (Integer) }
      @r = () -> S.h(by: "a")
    `)).toThrow("named arg 'by': expected Integer, got Text");
    expect(() => compileTree(`
      use S = "./s" as { h (Integer, Integer) -> (Integer) }
      two = () -> { return "a", 2 }
      @r = () -> S.h(...two())
    `)).toThrow('positional arg 1: expected Integer, got Text');
  });
});

describe("a builtin's typed param, given a union with a member it doesn't take — compile errors", () => {
  it('a param, an if, a call', () => {
    for (const src of [
      '@b = (v Text | Integer) -> Text.size(v)',
      '@b = (c Boolean) -> Text.size(if (c) "a" else 1)',
      'u = (c Boolean) -> if (c) "a" else 1\n      @b = (c Boolean) -> Text.size(u(c))',
    ]) expect(() => compileTree(src)).toThrow("'Text.size' takes a Text, got Text | Integer");
  });

  it('a pattern slot, by what it takes', () => {
    expect(() => compileTree(`
      @p = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else 1)
    `)).toThrow("'Text.contains' arg 2 takes a Text or a Regex, got Text | Integer");
  });
});

describe("a field set, by its cell's type — compile errors", () => {
  it("a class's cell", () => {
    expect(() => compileTree(`
      Box = () -> *{ @n *Integer = 0 }
      b = Box()
      @field! = { b.n <- "x" }
    `)).toThrow("Cannot set 'b.n *Integer' to a value that is Text");
  });
});

describe('only a function is called — compile errors', () => {
  it("a term's value, a union, an actor, a call's reply", () => {
    expect(() => compileTree(`
      term P(Integer)
      @term = {
        p = P(1)
        return p(2)
      }
    `)).toThrow("'p' is a P, which isn't called");
    expect(() => compileTree(`
      @union = (k Integer | Text) -> k()
    `)).toThrow("'k' is 'Integer | Text', which isn't called");
    expect(() => compileTree(`
      Box = () -> *{ @n *Integer = 0 }
      @actor = {
        k = Box()
        return k()
      }
    `)).toThrow("'k' is a Box, which isn't called");
    expect(() => compileTree(`
      two = () -> 2
      @result = () -> two()()
    `)).toThrow("'two()' is an Integer, which isn't called");
  });
});
