import { compileTree, functionIn, printContract } from '../helpers.js';

// In transit, a value's type may be composed; at rest, a name with no written type refuses one
// composed (notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is
// typed"). The compiler composes a List's element from a literal's elements of more than one
// type, or a List function's put of what its element doesn't hold.

describe('a composed List in transit, and a type written', () => {
  const tree = compileTree(String.raw`
    g = () : List[Integer | Text] -> [1, "a"]
    f = () : List[Integer | Text] -> List.append([1], "a")
    fns = (h (Integer) -> (Integer), n Integer) : List[(Integer) -> (Integer) | Integer] -> [&h, n]
    @transit = () -->
      xs List[Integer | Text] = [1, 2, 3] |> List.append("a") |> List.append("b")
      ys List[Integer | Text] = List.concat([1], ["a"])
      return v: List.size(xs) + List.size(ys)
    end @transit
    @rest = (u Integer | Text) -->
      nulls = [1, null]
      written = g()
      held = [u, 1]
      return v: List.size(nulls) + List.size(written) + List.size(held)
    end @rest
  `);

  it('a declared slot takes what each put composes', () => {
    const body = functionIn(tree, '@transit').body;
    expect(printContract(body[0])).toBe('xs List[Integer | Text] declared');
    expect(printContract(body[1])).toBe('ys List[Integer | Text] declared');
  });

  it('a declared reply takes a composed List', () => {
    expect(printContract(functionIn(tree, 'g'))).toBe('g replies ["List[Integer | Text]"], () -> (List[Integer | Text]), as a value () -> (List[Integer | Text])');
    expect(printContract(functionIn(tree, 'f'))).toBe('f replies ["List[Integer | Text]"], () -> (List[Integer | Text]), as a value () -> (List[Integer | Text])');
  });

  it("a function's type is a List's element", () => {
    expect(printContract(functionIn(tree, 'fns'))).toBe('fns replies ["List[(Integer) -> (Integer) | Integer]"], ((Integer) -> (Integer), Integer) -> (List[(Integer) -> (Integer) | Integer]), as a value ((Integer) -> (Integer), Integer) -> (List[(Integer) -> (Integer) | Integer])');
  });

  it('at rest: null composes into ?, and a union written is no composition', () => {
    const bind = (name) => functionIn(tree, '@rest').body.find(st => st.name === name);
    expect(printContract(bind('nulls'))).toBe('nulls List[Integer | null]');
    expect(printContract(bind('written'))).toBe('written List[Integer | Text]');
    expect(printContract(bind('held'))).toBe('held List[Integer | Text]');
  });
});

describe('a composed List at rest with no written type — compile errors', () => {
  it('a literal of mixed elements, bound', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        list = [1, "a"]
        return v: 1
      end @go
    `)).toThrow("'list' is bound with no written type to a type the compiler composed, List[Integer | Text]: write it, 'list List[Integer | Text] = …'");
  });

  it('a put that composes, bound', () => {
    expect(() => compileTree(String.raw`
      @go = (ints List[Integer]) -->
        ys = List.append(ints, "a")
        return v: 1
      end @go
    `)).toThrow("'ys' is bound with no written type to a type the compiler composed, List[Integer | Text]: write it, 'ys List[Integer | Text] = …'");
  });

  it('a composed List through another List function', () => {
    expect(() => compileTree(String.raw`
      @go = (ints List[Integer]) -->
        ys = List.reverse(List.append(ints, "a"))
        return v: 1
      end @go
    `)).toThrow("'ys' is bound with no written type to a type the compiler composed, List[Integer | Text]");
  });

  it('a List of composed Lists', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        xs = [[1], ["a"]]
        return v: 1
      end @go
    `)).toThrow("'xs' is bound with no written type to a type the compiler composed, List[List[Integer] | List[Text]]");
  });

  it('a reply with no declared reply', () => {
    expect(() => compileTree(String.raw`
      f = () -> List.append([1], "a")
      @go = () -> 1
    `)).toThrow("'f' replies a type the compiler composed, List[Integer | Text], with no declared reply: declare it, ': List[Integer | Text]'");
  });

  it("a reply's field", () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        return v: [1, "a"]
      end @go
    `)).toThrow("'@go' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });
});

describe('a composed type carried to rest — compile errors', () => {
  it("an if's branch", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean, ints List[Integer]) -->
        ys = if (c) List.append(ints, "a") else ints
        return v: List.size(ys)
      end @go
    `)).toThrow("'ys' is bound with no written type to a type the compiler composed, List[Integer | Text] | List[Integer]");
  });

  it("a ??'s side", () => {
    expect(() => compileTree(String.raw`
      @go = (xs List[Integer]?) -->
        ys = xs ?? [1, "a"]
        return v: List.size(ys)
      end @go
    `)).toThrow("'ys' is bound with no written type to a type the compiler composed, List[Integer] | List[Integer | Text]");
  });

  it('an element read, its null written ?', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x = List.first([1, "a"])
        return v: x
      end @go
    `)).toThrow("'x' is bound with no written type to a type the compiler composed, Integer | Text?: write it, 'x Integer | Text? = …'");
  });

  it('a parenthesized value', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        ys = ([1, "a"])
        return v: List.size(ys)
      end @go
    `)).toThrow("'ys' is bound with no written type to a type the compiler composed, List[Integer | Text]");
  });

  it("an if's branch, replied", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -> if (c) [1, "a"] else [2]
    `)).toThrow("'@go' replies a type the compiler composed, List[Integer | Text] | List[Integer], with no declared reply");
  });

  it('a function value names the bind it is', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        f = () -> [1, "a"]
        return v: List.size(f())
      end @go
    `)).toThrow("'f' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });
});

describe('a composed type carried to rest, its type written', () => {
  const tree = compileTree(String.raw`
    @go = (c Boolean) -->
      ys List[Integer | Text] = if (c) [1, "a"] else [2]
      x Integer | Text? = List.first([1, "a"])
      return v: List.size(ys), w: x
    end @go
  `);

  it('takes the type written', () => {
    const body = functionIn(tree, '@go').body;
    expect(printContract(body.find(st => st.name === 'ys'))).toBe('ys List[Integer | Text] declared');
    expect(printContract(body.find(st => st.name === 'x'))).toBe('x Integer | Text | null declared');
  });
});

describe('a written List type judges what it holds — compile errors', () => {
  it('a literal of mixed elements bound to a List of one', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        xs List[Integer] = [1, "a"]
        return v: 1
      end @go
    `)).toThrow("Cannot bind 'xs List[Integer]' to a value that is List[Integer | Text]");
  });

  it('a composed put bound to the List it was', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        xs List[Integer] = [1, 2] |> List.append("a")
        return v: 1
      end @go
    `)).toThrow("Cannot bind 'xs List[Integer]' to a value that is List[Integer | Text]");
  });

  it('a literal of mixed elements given for a List param', () => {
    expect(() => compileTree(String.raw`
      g = (xs List[Integer]) -> 1
      @go = () -> g([1, "a"])
    `)).toThrow("'g()' positional arg 1: 'List[Integer | Text]' is not assignable to 'List[Integer]'");
  });

  it('a seek must fit: contains', () => {
    expect(() => compileTree(String.raw`
      @go = () -> result: List.contains([1, 2], "a")
    `)).toThrow('List.contains on List[Integer]: argument type Text is not compatible with element type Integer');
  });
});
