import { compileTree } from '../helpers.js';

describe("set operation — compile errors", () => {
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

  it("non-ref actor — set from if block is compile error", () => {
    expect(() =>
      compileTree(`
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

      @test! = () -->
        b = Box(0)
        if true
          b <- 42
        :value Integer = b.get()
        return :value
      end @test!
    `),
    ).toThrow(/only '\*Type' variables support '<-'/);
  });

  it("non-ref actor — set from lambda is compile error", () => {
    expect(() =>
      compileTree(`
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

      @test! = () -->
        b = Box(0)
        fn! = { b <- 55 }
        fn!()
        :value Integer = b.get()
        return :value
      end @test!
    `),
    ).toThrow(/only '\*Type' variables support '<-'/);
  });
});
