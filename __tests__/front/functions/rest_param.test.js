import { compileTree, functionIn, printContract } from '../helpers.js';

// A rest param takes its type, as a destructure's rest is typed by its source
// (notes/rest-param-takes-its-type-2026-12-23.md). Gathering into a List is not built, so no rest
// param compiles.
describe('a rest param — compile errors', () => {
  const untyped = "A rest param takes its type: '...xs List'";

  it('a handler', () => {
    expect(() => compileTree(`
      @f = (...xs) -> { return 1 }
    `)).toThrow(untyped);
  });

  it('a handler, after another param', () => {
    expect(() => compileTree(`
      @f = (n Integer, ...xs) -> n
    `)).toThrow(untyped);
  });

  it('a private function', () => {
    expect(() => compileTree(`
      g = (...xs) -> 1
      @f = () -> g(1)
    `)).toThrow(untyped);
  });

  it('a lambda', () => {
    expect(() => compileTree(`
      @f = () -> {
        g = (...xs) -> 1
        return g(1)
      }
    `)).toThrow(untyped);
  });

  it("a class's function", () => {
    expect(() => compileTree(`
      C = () -> *{ @g = (...xs) -> 1 }
      @f = () -> C().g(1)
    `)).toThrow(untyped);
  });

  it('a constructor', () => {
    expect(() => compileTree(`
      C = (...xs) -> *{ @g = () -> 1 }
      @f = () -> C(1).g()
    `)).toThrow(untyped);
  });

  it('a clause of an overload', () => {
    expect(() => compileTree(`
      @f = (
        0 -> 0
        (...xs) -> 1
      )
    `)).toThrow();
  });

  it('typed', () => {
    expect(() => compileTree(`
      @f = (...xs List) -> { return 1 }
    `)).toThrow("A rest param's gathering is not built: '...xs'");
  });
});

// A destructure's rest is typed by its source.
describe("a destructure's rest", () => {
  const tree = compileTree(`
    two = () -> { return 1, 2, k: "a" }
    @go = {
      ...t = (1, k: "a")
      a, :k, ...more = two()
      return t, more
    }
  `);

  it('is typed by its source', () => {
    expect(functionIn(tree, '@go').body.filter(s => s.type === 'Assign' && /^(t|more)$/.test(s.name)).map(printContract)).toEqual([
      't (Integer, k: Text) decoded',
      'more (Integer) decoded',
    ]);
  });
});
