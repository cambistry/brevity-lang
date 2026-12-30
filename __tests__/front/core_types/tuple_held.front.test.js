import { compileTree, functionIn, printBinds } from '../helpers.js';

// A tuple is no type (notes/tuple-is-no-type-2026-12-23.md): a bind takes one value, a tuple is
// held only by `...t = …`, and spread into a call's args by `...`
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
    `)).toThrow("The tuple written for 's' is 2 values, and a bind takes one (line 3). Take them apart: 'a, b = …', or hold them: '...s = …'");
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
});

describe('a tuple held, and spread into args', () => {
  const tree = compileTree(`
    f = (a Integer, b Integer, k: Text) -> a + b
    g = (x Integer) -> x
    p = (x Text) -> x
    h = (&g, &p)
    @go = {
      ...w = (1, 2, k: "a")
      return f(...w), h
    }
  `);
  const body = functionIn(tree, '@go').body;

  it('a written tuple held by its spread, its slots typed; an overload, a tuple of functions, compiles', () => {
    expect(printBinds(body, ['w'])).toEqual([
      'w (Integer, Integer, k: Text)',
    ]);
  });

  it('a tuple standing as an arg is its slots, each read typed as it is', () => {
    const fw = body.at(-1).fields[0].expr;
    expect(fw.args.flatMap(a => (a.type === 'NamedArgsBag'
      ? Object.entries(a.fields).map(([k, v]) => `${k}: ${v.object.name}["${v.key}"] ${v.ty}`)
      : [`${a.object.name}[${a.index}] ${a.ty}`]))).toEqual(['w[0] Integer', 'w[1] Integer', 'k: w["k"] Text']);
  });
});
