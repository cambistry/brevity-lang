import { compileTree, functionIn } from '../helpers.js';

describe("set operation — compile errors", () => {
  // `<-` writes a cell: a name bound to a value is no cell, a local's or a param's.
  it("a local bound to a value can't be set", () => {
    expect(() => compileTree(`
      @test! = {
        x Integer = 0
        x <- 5
        return x
      }
    `)).toThrow("Cannot set 'x' — only 'ref' variables and actor references support '<-'");
  });

  it("a param, not a ref, can't be set", () => {
    expect(() => compileTree('@test. = (x Integer) -> { x <- 5 }')).toThrow("Cannot set 'x' — only 'ref' variables and actor references support '<-'");
  });

  // Several values set at once are an actor's `set`: a name holding no actor has none.
  it("several values can't be set on a value or a cell of no actor", () => {
    expect(() => compileTree(`
      @a! = {
        x = 3
        x <- 1, 2
        return x
      }
    `)).toThrow("Cannot set 'x': it doesn't name an actor");
    expect(() => compileTree(`
      n *Integer = 0
      @b! = {
        n <- 1, 2
        return n
      }
    `)).toThrow("Cannot set 'n': it doesn't name an actor");
  });

  it("a param holding an actor, not a ref, can't be set", () => {
    expect(() => compileTree(`
      Box = () -> *{
        v *Integer = 0
        @set! = (n Integer) -> { v <- n }
      }
      @c. = (b Box) -> { b <- 4 }
    `)).toThrow("Cannot set 'b' — only 'ref' variables and actor references support '<-'");
  });

  // A write into a cell is judged as a bind of the cell's type is: a built-in scalar, a
  // List of what it holds, a declared type. A one-field type takes its field's value.
  it("a write of a value the cell's type can't hold", () => {
    expect(() => compileTree(`
      n *Integer = 1
      @go! = { n <- "x" }
    `)).toThrow("Cannot set 'n *Integer' to a value that is Text");
  });

  it("a List of what the cell's List can't hold", () => {
    expect(() => compileTree(`
      xs *List[Integer] = []
      @go! = { xs <- ["a"] }
    `)).toThrow("Cannot set 'xs *List[Integer]' to a value that is List[Text]");
  });

  it("a List into a cell of a declared type", () => {
    expect(() => compileTree(`
      term Lines(Text)
      ls *Lines = Lines("a")
      @go! = { ls <- ["x", "y"] }
    `)).toThrow("Cannot set 'ls *Lines' to a value that is List[Text]");
  });

  it("a bind of a declared type is judged the same", () => {
    expect(() => compileTree(`
      term Pair(a: Integer, b: Integer)
      @go = {
        p Pair = 3
        return p
      }
    `)).toThrow("Cannot bind 'p Pair' to a value that is Integer");
  });
});

// A name bound to an actor (`b = Box(0)`) takes `b <- v` as its `set` (src/validate.js
// lowerPointerWrites), in an `if` block and a lambda as at a body's top level.
describe('an actor set by its name, in a block', () => {
  const tree = compileTree(`
    Box = *(
        seed Integer
    ) -->
      value *Integer = seed

      set = (
        n Integer
      ) -->
        value <- n
      end set

      @get = () -->
        return value: value
      end @get
    end Box

    @inIf! = () -->
      b = Box(0)
      if true
        b <- 42
      :value Integer = b.get()
      return :value
    end @inIf!

    @inLambda! = () -->
      b = Box(0)
      fn! = { b <- 55 }
      fn!()
      :value Integer = b.get()
      return :value
    end @inLambda!
  `);
  const shown = (s) => `${s.type} ${s.name} of ${s.className}`;

  it('in an if block, is its set', () => {
    expect(shown(functionIn(tree, '@inIf!').body[1].expr.then.body[0])).toEqual('ActorSetStatement b of Box');
  });

  it('in a lambda, is its set', () => {
    expect(shown(functionIn(tree, '@inLambda!').body[1].value.body[0])).toEqual('ActorSetStatement b of Box');
  });
});
