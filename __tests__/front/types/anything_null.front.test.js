import { compileTree, functionIn, printContract } from '../helpers.js';

// `Anything` holds any value but null; `Anything?` holds null too
// (notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed"). A value
// read out of an `Anything?` is used through `as`, or given a default.

describe('Anything? takes null', () => {
  const tree = compileTree(String.raw`
    c *Anything? = null
    take = (a Anything?) -> 1
    @bound = () -->
      x Anything? = null
      return v: take(null)
    end @bound
    @listed = () -->
      xs List[Anything?] = [1, null]
      return v: List.size(xs)
    end @listed
    @replied = () : Anything? -> null
    @read = (a Anything?) -->
      n Integer = a as Integer
      y Anything = a ?? 0
      return v: n
    end @read
  `);

  it('a bind, a cell, a param and a List element', () => {
    expect(printContract(functionIn(tree, '@bound').body[0])).toBe('x Anything | null declared');
    expect(printContract(functionIn(tree, '@listed').body[0])).toBe('xs List[Anything | null] declared');
  });

  it('a reply', () => {
    expect(printContract(functionIn(tree, '@replied'))).toBe('@replied replies null, () -> (Anything | null), as a value () -> (Anything | null)');
  });

  it("a read of one, through 'as' or with a default", () => {
    expect(printContract(functionIn(tree, '@read').body[0])).toBe('n Integer declared');
    expect(printContract(functionIn(tree, '@read').body[1])).toBe('y Anything declared');
  });
});

// \`as Anything\` is checked as it runs where the value may be null; a bare \`List\` holds any
// element, null too (\`List[Anything?]\`).
describe("'as Anything', and a bare List", () => {
  const tree = compileTree(String.raw`
    c *List = []
    @viaAs = (a Anything?) -->
      x Anything = a as Anything
      return v: x
    end @viaAs
    @settled = (a Integer) -->
      x Anything = a as Anything
      return v: x
    end @settled
    @put! = () -->
      c <- c |> List.append(null)
    end @put!
    @default = (a Anything? = null) -> 1
    @tail = (a Integer?) : Integer -> a as Integer
  `);

  it("a reply through 'as' is the type it asserts", () => {
    expect(printContract(functionIn(tree, '@tail'))).toBe('@tail replies ["Integer"], ([Integer | null]) -> (Integer), as a value ([Integer | null]) -> (Integer)');
  });

  it("'as Anything' of a value that may be null is checked as it runs", () => {
    const x = functionIn(tree, '@viaAs').body.find(st => st.name === 'x');
    expect(x.value.type).toBe('AsExpr');
    expect(x.value.desc).toBe('Anything');
  });

  it("'as Anything' of a value that holds no null is settled", () => {
    expect(functionIn(tree, '@settled').body.find(st => st.name === 'x').value.type).toBe('Identifier');
  });

  it('a bare List cell holds null', () => {
    expect(printContract(functionIn(tree, '@put!'))).toBe('@put! replies null, () => (), as a value () => (), replays on c');
  });
});

describe('Anything holds no null — compile errors', () => {
  it('a bind of null', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x Anything = null
        return v: 1
      end @go
    `)).toThrow("Cannot bind 'x Anything' to a value that is null: 'Anything' holds no null, 'Anything?' does");
  });

  it("a cell's value of null", () => {
    expect(() => compileTree(String.raw`
      c *Anything = null
      @go = () -> 1
    `)).toThrow("Cannot bind 'c *Anything' to a value that is null: 'Anything' holds no null, 'Anything?' does");
  });

  it('a write of null', () => {
    expect(() => compileTree(String.raw`
      c *Anything = 1
      @go! = () -->
        c <- null
      end @go!
    `)).toThrow("Cannot set 'c *Anything' to a value that is null: 'Anything' holds no null, 'Anything?' does");
  });

  it('null given for a param', () => {
    expect(() => compileTree(String.raw`
      take = (a Anything) -> 1
      @go = () -> take(null)
    `)).toThrow("'take()' positional arg 1 takes Anything, which holds no null");
  });

  it('a value that may be null, bound', () => {
    expect(() => compileTree(String.raw`
      @go = (a Anything?) -->
        x Anything = a
        return v: 1
      end @go
    `)).toThrow("Cannot bind 'x Anything' to a value that may be null (Anything | null): assert it with 'as Anything', or give a default with '??'");
  });

  it('a value that may be null, given for a param', () => {
    expect(() => compileTree(String.raw`
      take = (a Anything) -> 1
      @go = (a Anything?) -> take(a)
    `)).toThrow("'take()' positional arg 1 takes Anything, and this value may be null (Anything | null): assert it with 'as Anything', or give a default with '??'");
  });

  it('null in a List of Anything', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        xs List[Anything] = [1, null]
        return v: 1
      end @go
    `)).toThrow('holds no null: give a value, or make it a List[Anything?]');
  });

  it('null replied as Anything', () => {
    expect(() => compileTree(String.raw`
      @go = () : Anything -> null
    `)).toThrow("Cannot render null as Anything — no such rendering, so this 'as' can only fail");
  });

  it('a name bound to null, given for a param', () => {
    expect(() => compileTree(String.raw`
      take = (a Anything) -> 1
      @go = () -->
        x = null
        return v: take(x)
      end @go
    `)).toThrow("'take()' positional arg 1 takes Anything, and this value may be null (null): give it a value, or a default with '??'");
  });

  it('a value that may be null, replied by name', () => {
    expect(() => compileTree(String.raw`
      @go = (a Anything?) : (v: Anything) -> v: a
    `)).toThrow("'v' is declared Anything, and this value may be null (Anything | null): assert it with 'as Anything', or give a default with '??'");
  });

  it('a default of null', () => {
    expect(() => compileTree(String.raw`
      @go = (a Anything = null) -> 1
    `)).toThrow("Param 'a': its default is null, and it takes an Anything, which holds no null: make it 'Anything?'");
  });

  it('arithmetic on one that may be null', () => {
    expect(() => compileTree(String.raw`
      @go = (a Anything?) -->
        x = a * 2
        return v: 1
      end @go
    `)).toThrow("'*' takes a value, and this one may be null (Anything | null)");
  });
});

// Null given where no null is held is refused for every type, as for \`Anything\`.
describe('null where no null is held — compile errors', () => {
  it('null given for an Integer param', () => {
    expect(() => compileTree(String.raw`
      take = (a Integer) -> 1
      @go = () -> take(null)
    `)).toThrow("'take()' positional arg 1 takes Integer, which holds no null");
  });

  it('a write of null to a cell of a term', () => {
    expect(() => compileTree(String.raw`
      term P(Integer)
      c *P = P(1)
      @go! = () -->
        c <- null
      end @go!
    `)).toThrow("Cannot write 'c *P' null: it holds no null, so make it '*P?'");
  });

  it('null replied by name as an Integer', () => {
    expect(() => compileTree(String.raw`
      @go = () : (v: Integer) -> v: null
    `)).toThrow("'v' is declared Integer, which holds no null: give a value, or declare it Integer?");
  });

  it('an Integer default of null', () => {
    expect(() => compileTree(String.raw`
      @go = (a Integer = null) -> 1
    `)).toThrow("Param 'a': its default is null, and it takes an Integer, which holds no null: make it 'Integer?'");
  });

  it('a name bound to null, bound to an Integer', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x = null
        y Integer = x
        return v: 1
      end @go
    `)).toThrow("Cannot bind 'y Integer' to a value that may be null (null): give it a value, or a default with '??'");
  });
});
