import { compileTree, functionIn, printContract } from '../helpers.js';

// An empty `[]` is typed by where it stands: a typed slot, a param, a declared reply or `as`
// (notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed").

describe('an empty [] typed by where it stands', () => {
  const tree = compileTree(String.raw`
    cell *List[Integer] = []
    size = (xs List[Integer]) -> List.size(xs)
    @bound = () -->
      xs List[Integer] = []
      return v: xs
    end @bound
    @passed = () -> size([])
    @declared = () : (v: List[Text]) -->
      return v: []
    end @declared
    @claimed = () -> [] as List[Integer]
    @boundAs = () -->
      ys = [] as List[Text]
      return v: ys
    end @boundAs
  `);

  it('a typed bind', () => {
    expect(printContract(functionIn(tree, '@bound').body[0])).toBe('xs List[Integer] declared');
  });

  it('a param, a declared reply and an as', () => {
    expect(printContract(functionIn(tree, '@passed'))).toBe('@passed replies ["Integer"], () -> (Integer), as a value () -> (Integer)');
    expect(printContract(functionIn(tree, '@declared'))).toBe('@declared replies [{"v":"List[Text]"}], () -> (v: List[Text]), as a value () -> (v: List[Text])');
    expect(printContract(functionIn(tree, '@claimed'))).toBe('@claimed replies ["List[Integer]"], () -> (List[Integer]), as a value () -> (List[Integer])');
    expect(printContract(functionIn(tree, '@boundAs').body[0])).toBe('ys List[Text] declared');
  });
});

describe('an empty [] with nothing to type it — compile errors', () => {
  const bound = "An empty '[]' bound with no written type has no element type: write it, 'xs List[T] = []'";
  const replied = "An empty '[]' replied with no declared reply has no element type: declare the reply, or write '[] as List[T]'";

  it('a bind with no written type', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        list = []
        return v: list
      end @go
    `)).toThrow(bound);
  });

  it("an actor's bind with no written type", () => {
    expect(() => compileTree(String.raw`
      list = []
      @go = () -> 1
    `)).toThrow(bound);
  });

  it('one held in a List', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        xs = [[]]
        return v: 1
      end @go
    `)).toThrow(bound);
  });

  it('a field of a reply no header declares', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        return v: []
      end @go
    `)).toThrow(replied);
  });

  it('one held in a tuple replied', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        return v: (a: [])
      end @go
    `)).toThrow(replied);
  });

  it("a function's value, its reply undeclared", () => {
    expect(() => compileTree('@go = () -> []')).toThrow(replied);
  });
});

// An `if`'s branch is the value the `if` stands for: an empty `[]` in one is typed by where the
// `if` stands, never by a neighbouring branch.
describe('an empty [] in an if', () => {
  const tree = compileTree(String.raw`
    size = (xs List[Integer]) -> List.size(xs)
    @bound = (c Boolean) -->
      xs List[Integer] = if (c) [] else [1]
      return v: xs
    end @bound
    @passed = (c Boolean) -> size(if (c) [] else [1])
    @declared = (c Boolean) : (v: List[Integer]) -> v: if (c) [] else [1]
    @claimed = (c Boolean) -->
      ys = (if (c) [] else [1]) as List[Integer]
      zs = if (c) [] as List[Integer] else [1]
      return v: ys
    end @claimed
  `);

  it('under a typed bind, a param, a declared reply or an as', () => {
    expect(printContract(functionIn(tree, '@bound').body.find(s => s.name === 'xs'))).toBe('xs List[Integer] declared');
    expect(printContract(functionIn(tree, '@passed'))).toBe('@passed replies ["Integer"], (Boolean) -> (Integer), as a value (Boolean) -> (Integer)');
    expect(printContract(functionIn(tree, '@declared'))).toBe('@declared replies [{"v":"List[Integer]"}], (Boolean) -> (v: List[Integer]), as a value (Boolean) -> (v: List[Integer])');
    expect(printContract(functionIn(tree, '@claimed').body.find(s => s.name === 'ys'))).toBe('ys List[Integer] declared');
    expect(printContract(functionIn(tree, '@claimed').body.find(s => s.name === 'zs'))).toBe('zs List[Integer]');
  });
});

describe('an empty [] in an if at rest — compile errors', () => {
  const bound = "An empty '[]' bound with no written type has no element type: write it, 'xs List[T] = []'";
  const replied = "An empty '[]' replied with no declared reply has no element type: declare the reply, or write '[] as List[T]'";

  it('a bind of an if of empty branches', () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) [] else []
        return v: x
      end @go
    `)).toThrow(bound);
  });

  it('a bind where the other branch has elements', () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) [1] else []
        return v: x
      end @go
    `)).toThrow(bound);
  });

  it("a nested if's branch, and a braced one", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) [1] else if (c) [2] else []
        return v: x
      end @go
    `)).toThrow(bound);
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) [1] else {
          y = 1
          []
        }
        return v: x
      end @go
    `)).toThrow(bound);
  });

  it('an if with no else', () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) []
        return v: x
      end @go
    `)).toThrow(bound);
  });

  it('one held in a branch', () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) [[]] else [[1]]
        return v: x
      end @go
    `)).toThrow(bound);
  });

  it('a reply no header declares, a field and the whole value', () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -> v: if (c) [] else [1]
    `)).toThrow(replied);
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -> if (c) [] else [1]
    `)).toThrow(replied);
  });

  it("a lambda's reply", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        f = () -> if (c) [] else [1]
        return v: 1
      end @go
    `)).toThrow(replied);
  });
});
