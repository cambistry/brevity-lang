import { compileTree, functionIn, printContract } from '../helpers.js';

const bind = (tree, fn, name) => functionIn(tree, fn).body.find(st => st.name === name);

// A List's element is its own type, its null included: a `List[Integer?]` isn't a `List[Integer]`
// wherever a List is bound or written, as it isn't an arg's.

describe('a List of an element with null, where its null fits', () => {
  const tree = compileTree(String.raw`
    c *List[Integer?] = []
    @bind = (xs List[Integer?]) -> {
      ys List[Integer?] = xs
      return List.size(ys)
    }
    @write! = (xs List[Integer?]) -> { c <- xs }
    @anything = (xs List) -> {
      ys List[Anything?] = xs
      return List.size(ys)
    }
    @bare = (xs List[Integer?]) -> {
      ys List = xs
      return List.size(ys)
    }
  `);

  it('a bind and a write of the same element', () => {
    expect(printContract(bind(tree, '@bind', 'ys'))).toBe('ys List[Integer | null] declared');
  });

  it('a bare List is a List[Anything?], and takes any', () => {
    expect(printContract(bind(tree, '@anything', 'ys'))).toBe('ys List[Anything | null] declared');
    expect(printContract(bind(tree, '@bare', 'ys'))).toBe('ys List[Anything | null] declared');
  });
});

describe('a List of an element with null, where its null doesn’t fit — compile errors', () => {
  it('a bind', () => {
    expect(() => compileTree(String.raw`
      @bind = (xs List[Integer?]) -> {
        ys List[Integer] = xs
        return List.size(ys)
      }
    `)).toThrow("Cannot bind 'ys List[Integer]' to a value that is List[Integer | null]");
  });

  it("a cell's write", () => {
    expect(() => compileTree(String.raw`
      c *List[Integer] = []
      @write! = (xs List[Integer?]) -> { c <- xs }
    `)).toThrow("Cannot set 'c *List[Integer]' to a value that is List[Integer | null]");
  });

  it('a named reply', () => {
    expect(() => compileTree(String.raw`
      @named = (xs List[Integer?]) : (ys: List[Integer]) -> (ys: xs)
    `)).toThrow("'@named' declares '(ys: List[Integer])', and a path returns (ys: List[Integer | null]) (line 2)");
  });

  it("a term's field", () => {
    expect(() => compileTree(String.raw`
      term T(ys: List[Integer])
      @field = (xs List[Integer?]) -> T(ys: xs)
    `)).toThrow("named arg 'ys': 'List[Integer | null]' is not assignable to 'List[Integer]'");
  });

  it('a Map’s value', () => {
    expect(() => compileTree(String.raw`
      @mapv = (m Map[Text, Integer?]) -> {
        n Map[Text, Integer] = m
        return n
      }
    `)).toThrow("Cannot bind 'n Map[Text, Integer]' to a value that is Map[Text, Integer | null]");
  });

  it('a bare List into a List[Anything]', () => {
    expect(() => compileTree(String.raw`
      @bare = (xs List) -> {
        ys List[Anything] = xs
        return List.size(ys)
      }
    `)).toThrow("Cannot bind 'ys List[Anything]' to a value that is List");
  });
});
