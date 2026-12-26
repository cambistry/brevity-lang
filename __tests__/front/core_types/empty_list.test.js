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
