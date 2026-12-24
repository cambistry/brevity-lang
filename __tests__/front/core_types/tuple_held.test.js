import { compileTree, functionIn, printBinds } from '../helpers.js';

// A tuple is no type (notes/tuple-is-no-type-2026-12-23.md): a bind takes one value, a tuple is
// held only by `...t = …`, and a tuple standing as an arg spreads into the call's args.
describe('a tuple held — compile errors', () => {
  it('a bind of a written tuple takes its one value: a named value written for it is abandoned', () => {
    expect(() => compileTree(`
      @go = {
        a = (1, k: "a")
        return a
      }
    `)).toThrow("'a' takes one value, and the named 'k' written for it is made and abandoned (line 3). Hold the tuple: '...a = …'");
  });

  it('nor several values', () => {
    expect(() => compileTree(`
      @go = {
        s = 1, 2
        return s
      }
    `)).toThrow("'s' takes one value, and 2 are written (line 3). Take them apart: 'a, b = …', or hold the tuple: '...s = …'");
  });

  // A call of a function replying its rest is typed by its args: several values, as a call of two is.
  it('nor a call replying its rest, given two args', () => {
    expect(() => compileTree(`
      allOf = (...ys) -> { return ys }
      @go = {
        v = allOf(1, "y")
        return v
      }
    `)).toThrow("'allOf()' replies 2 values, and a bind takes one. Take them apart: 'a, b = …'");
  });

  it('a call replying its rest, beside another value: one value is asked for', () => {
    expect(() => compileTree(`
      allOf = (...ys) -> { return ys }
      @go = { return allOf(1, "y"), 1 }
    `)).toThrow("'allOf()' replies 2 values, and this takes one value");
  });

  it('nor a tuple spread for it', () => {
    expect(() => compileTree(`
      @go = {
        ...a = (1, k: 2)
        c = (...a)
        return c
      }
    `)).toThrow("'c' takes one value, and a tuple is spread for it (line 4). Hold the tuple: '...c = …'");
  });

  it('a tuple is taken apart as it is: a spread reads a type\'s value', () => {
    expect(() => compileTree(`
      @go = {
        ...t = (1, k: "a")
        a, :k = ...t
        return a, k
      }
    `)).toThrow("'...t' takes a type's value apart, and 't' is a tuple: a destructure takes it apart as it is, 'a, :k = t'");
  });

  it('a call\'s reply, the same', () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = {
        a, :k = ...two()
        return a, k
      }
    `)).toThrow("'...two(…)' takes a type's value apart, and this is a tuple: a destructure takes it apart as it is, 'a, :k = two(…)'");
  });

  it('a spread structures: one into a call is no form', () => {
    expect(() => compileTree(`
      f = (a Integer, k: Text) -> a
      @go = {
        ...t = (1, k: "a")
        return f(...t)
      }
    `)).toThrow();
  });
});

describe('a tuple held, and spread into args', () => {
  const tree = compileTree(`
    f = (a Integer, b Integer, k: Text) -> a + b
    g = (x Integer) -> x
    p = (x Text) -> x
    h = (&g, &p)
    @go = {
      ...w = (1, 2, k: "a")
      return f(w), f(w, k: "z"), h
    }
  `);
  const body = functionIn(tree, '@go').body;

  it('a written tuple held by its spread, its slots typed; an overload, a tuple of functions, compiles', () => {
    expect(printBinds(body, ['w'])).toEqual([
      'w (Integer, Integer, k: Text) decoded',
    ]);
  });

  it('a tuple standing as an arg is its slots, each read typed as it is', () => {
    const [fw, fwk] = body.at(-1).fields.map(x => x.expr);
    expect(fw.args.flatMap(a => (a.type === 'NamedArgsBag'
      ? Object.entries(a.fields).map(([k, v]) => `${k}: ${v.object.name}["${v.key}"] ${v.ty}`)
      : [`${a.object.name}[${a.index}] ${a.ty}`]))).toEqual(['w[0] Integer', 'w[1] Integer', 'k: w["k"] Text']);
    // A name written beside it comes after it, and takes its place.
    expect(fwk.args.flatMap(a => (a.type === 'NamedArgsBag'
      ? Object.entries(a.fields).map(([k, v]) => `${k}: ${v.type}`)
      : [`${a.object.name}[${a.index}] ${a.ty}`]))).toEqual(['w[0] Integer', 'w[1] Integer', 'k: StringLiteral']);
  });
});
