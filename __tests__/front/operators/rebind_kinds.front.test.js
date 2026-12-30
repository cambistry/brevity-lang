import { compileTree } from '../helpers.js';

// A rebind keeps its name's type, every kind alike; a name bound to a function or a constructor is
// never bound again; an overload is extended only before it's referenced
// (notes/overload-extended-before-reference-2026-12-18.md).
describe("a rebind of another type — compile errors", () => {
  it('a term, in a body, a lambda, a class and at file level', () => {
    for (const src of [
      '@r = {\n        p = P(1)\n        p = Q(2)\n        return p\n      }',
      '@r = {\n        g = () -> {\n          p = P(1)\n          p = Q(2)\n          return p\n        }\n        return g()\n      }',
      'K = () -> *{\n        p = P(1)\n        p = Q(2)\n        @g = { return p }\n      }\n      @r = { return K().g() }',
      'p = P(1)\n      p = Q(2)\n      @r = { return p }',
    ]) {
      expect(() => compileTree(`
        term P(Integer)
        term Q(Integer)
        ${src}
      `)).toThrow("Cannot bind 'p' to a value that is Q: a rebind keeps the name's type, P. Bind a new name");
    }
    expect(() => compileTree(`
      term P(Integer)
      @r = {
        p = P(1)
        p = 1
        return p
      }
    `)).toThrow("Cannot bind 'p' to a value that is Integer: a rebind keeps the name's type, P. Bind a new name");
  });

  it('a List by its element, in a body and at file level', () => {
    expect(() => compileTree(`
      @r = {
        xs = [1]
        xs = ["a"]
        return xs
      }
    `)).toThrow("Cannot bind 'xs' to a value that is List[Text]: a rebind keeps the name's type, List[Integer]. Bind a new name");
    expect(() => compileTree(`
      ys = [1]
      ys = ["a"]
      @r = { return ys }
    `)).toThrow("Cannot bind 'ys' to a value that is List[Text]: a rebind keeps the name's type, List[Integer]. Bind a new name");
  });

  it("an actor by its class: a parent's instance isn't a subclass's", () => {
    expect(() => compileTree(`
      A = () -> *{ @a = { return 1 } }
      B = A ^ () -> *{ @b = { return 2 } }
      @r = {
        x = B()
        x = A()
        return x.a()
      }
    `)).toThrow("Cannot bind 'x' to a value that is A: a rebind keeps the name's type, B. Bind a new name");
  });
});

describe('a name bound to a function or a constructor, bound again — compile errors', () => {
  it('to a value, to a function, by a destructure; a param; a class body; at file level', () => {
    for (const [src, line] of [
      ['@r = {\n        g = () -> 5\n        g = 6\n        return g\n      }', 4],
      ['@r = {\n        g = () -> 5\n        g = () -> 6\n        return g()\n      }', 4],
      ['two = () -> { return 1, 2 }\n      @r = {\n        g = () -> 5\n        g, b = two()\n        return g\n      }', 5],
      ['K = () -> *{\n        g = () -> 5\n        g = 6\n        @r = { return g }\n      }\n      @s = { return K().r() }', 4],
      ['g = () -> 5\n      g = 6\n      @r = { return g }', 3],
    ]) {
      expect(() => compileTree(`
      ${src}
    `)).toThrow(`'g' is bound to a function, which is never bound again (line ${line}): bind a new name`);
    }
    expect(() => compileTree(`
      one = (x Integer) -> x
      param = (h (Integer) -> (Integer)) -> {
        h = &one
        return h(1)
      }
      @r = { return param(&one) }
    `)).toThrow("'h' is bound to a function, which is never bound again (line 4): bind a new name");
    expect(() => compileTree(`
      K = () -> *{ @a = { return 1 } }
      @r = {
        m = K
        m = 5
        return m
      }
    `)).toThrow("'m' is bound to a constructor, which is never bound again (line 5): bind a new name");
  });
});

describe("an overload extended after it's referenced — compile errors", () => {
  it('by a reference, a call, an interpolation, a class; in a body', () => {
    for (const ref of ['j = &k', '@a = { return k() }', '@a = { return "#{k()}" }', 'B = () -> *{ @b = { return k() } }']) {
      expect(() => compileTree(`
        k = () -> 5
        ${ref}
        k << (n Integer) -> n
        @z = { return k(1) }
      `)).toThrow("A clause is added to 'k' after it's referenced (line 3): add an overload's clauses before any reference to it");
    }
    expect(() => compileTree(`
      @r = {
        g = () -> 5
        x = g()
        g << (n Integer) -> n
        return x + g(2)
      }
    `)).toThrow("A clause is added to 'g' after it's referenced (line 4): add an overload's clauses before any reference to it");
  });
});
