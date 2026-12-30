import { extract } from '../../../index.js';
import { compileTree } from '../helpers.js';

// A bracket's items are separated by commas or by line breaks, never both
// (notes/commas-or-line-breaks-2026-12-29.md). A use's destructure is read alone (extract): its
// source's document isn't at hand.

describe("a bracket's separator: commas or line breaks — allowed", () => {
  it("a term's fields, by commas", () => {
    expect(() => compileTree(`
      term Game(
        a: Integer,
        b: Integer,
        c: Text,
      )
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a term's fields, by line breaks", () => {
    expect(() => compileTree(`
      term Game(
        a: Integer
        b: Integer
        c: Text
      )
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a header's entries, by commas", () => {
    expect(() => compileTree(`
      *(
        a: Integer,
        b: Integer,
        c: Text,
      ) -->
      @f = () -> a
    `)).not.toThrow();
  });

  it("a header's entries, by line breaks", () => {
    expect(() => compileTree(`
      *(
        a: Integer
        b: Integer
        c: Text
      ) -->
      @f = () -> a
    `)).not.toThrow();
  });

  it("a call's positional args, by commas", () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a + b + c
      @f = () -> g(
        1,
        2,
        3,
      )
    `)).not.toThrow();
  });

  it("a call's positional args, by line breaks", () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a + b + c
      @f = () -> g(
        1
        2
        3
      )
    `)).not.toThrow();
  });

  it("a call's named args, by commas", () => {
    expect(() => compileTree(`
      g = (a: Integer, b: Integer, c: Integer) -> a + b + c
      @f = () -> g(
        a: 1,
        b: 2,
        c: 3,
      )
    `)).not.toThrow();
  });

  it("a call's named args, by line breaks", () => {
    expect(() => compileTree(`
      g = (a: Integer, b: Integer, c: Integer) -> a + b + c
      @f = () -> g(
        a: 1
        b: 2
        c: 3
      )
    `)).not.toThrow();
  });

  it("a function's params, by commas", () => {
    expect(() => compileTree(`
      @f = (
        a Integer,
        b Integer,
        c Integer,
      ) -> a + b + c
    `)).not.toThrow();
  });

  it("a function's params, by line breaks", () => {
    expect(() => compileTree(`
      @f = (
        a Integer
        b Integer
        c Integer
      ) -> a + b + c
    `)).not.toThrow();
  });

  it("a subclass's params, by commas", () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{}
      U = T ^ (
        a Integer,
        b Integer,
        c: Text,
      ) -> *{
        super(a)
        @s = () -> a + b
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a subclass's params, by line breaks", () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{}
      U = T ^ (
        a Integer
        b Integer
        c: Text
      ) -> *{
        super(a)
        @s = () -> a + b
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it('a List, by commas', () => {
    expect(() => compileTree(`
      @f = () -> [
        1,
        2,
        3,
      ]
    `)).not.toThrow();
  });

  it('a List, by line breaks', () => {
    expect(() => compileTree(`
      @f = () -> [
        1
        2
        3
      ]
    `)).not.toThrow();
  });

  it('a tuple replied, by commas', () => {
    expect(() => compileTree(`
      @f = () -> {
        return (
        a: 1,
        b: 2,
        c: 3,
      )
      }
    `)).not.toThrow();
  });

  it('a tuple replied, by line breaks', () => {
    expect(() => compileTree(`
      @f = () -> {
        return (
        a: 1
        b: 2
        c: 3
      )
      }
    `)).not.toThrow();
  });

  it('a tuple held, by commas', () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (
        1,
        2,
        3,
      )
        return ...t
      }
    `)).not.toThrow();
  });

  it('a tuple held, by line breaks', () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (
        1
        2
        3
      )
        return ...t
      }
    `)).not.toThrow();
  });

  it('a tuple as a value, by commas', () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a
      @f = () -> g(...(
        1,
        2,
        3,
      ))
    `)).not.toThrow();
  });

  it('a tuple as a value, by line breaks', () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a
      @f = () -> g(...(
        1
        2
        3
      ))
    `)).not.toThrow();
  });

  it("a List's destructure, by commas", () => {
    expect(() => compileTree(`
      @f = () -> {
        [
        x,
        y,
        z,
      ] = [1, 2, 3]
        return x + y + z
      }
    `)).not.toThrow();
  });

  it("a List's destructure, by line breaks", () => {
    expect(() => compileTree(`
      @f = () -> {
        [
        x
        y
        z
      ] = [1, 2, 3]
        return x + y + z
      }
    `)).not.toThrow();
  });

  it("a tuple's destructure, by commas", () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (1, 2, 3)
        (
        x,
        y,
        z
      ) = ...t
        return x + y + z
      }
    `)).not.toThrow();
  });

  it("a tuple's destructure, by line breaks", () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (1, 2, 3)
        (
        x
        y
        z
      ) = ...t
        return x + y + z
      }
    `)).not.toThrow();
  });

  it("a type's slots, by commas", () => {
    expect(() => compileTree(`
      @f = () : (
        a: Integer,
        b: Integer,
        c: Text,
      ) -> {
        return (a: 1, b: 2, c: "x")
      }
    `)).not.toThrow();
  });

  it("a type's slots, by line breaks", () => {
    expect(() => compileTree(`
      @f = () : (
        a: Integer
        b: Integer
        c: Text
      ) -> {
        return (a: 1, b: 2, c: "x")
      }
    `)).not.toThrow();
  });

  it("a function type's inputs, by commas", () => {
    expect(() => compileTree(`
      @f = (g (
        Integer,
        Integer,
        Text,
      ) -> (Integer)) -> 1
    `)).not.toThrow();
  });

  it("a function type's inputs, by line breaks", () => {
    expect(() => compileTree(`
      @f = (g (
        Integer
        Integer
        Text
      ) -> (Integer)) -> 1
    `)).not.toThrow();
  });

  it("an overload's clauses, by commas", () => {
    expect(() => compileTree(`
      sign = (
        0 -> "z",
        1 -> "o",
        (n Integer) -> "m",
      )
      @f = () -> sign(1)
    `)).not.toThrow();
  });

  it("an overload's clauses, by line breaks", () => {
    expect(() => compileTree(`
      sign = (
        0 -> "z"
        1 -> "o"
        (n Integer) -> "m"
      )
      @f = () -> sign(1)
    `)).not.toThrow();
  });

  it("a function type's outputs, by commas", () => {
    expect(() => compileTree(`
      @f = (g (Integer) -> (
        a: Integer,
        b: Integer,
        c: Text,
      )) -> 1
    `)).not.toThrow();
  });

  it("a function type's outputs, by line breaks", () => {
    expect(() => compileTree(`
      @f = (g (Integer) -> (
        a: Integer
        b: Integer
        c: Text
      )) -> 1
    `)).not.toThrow();
  });

  it("a constructor profile's params, by commas", () => {
    expect(() => compileTree(`
      make = (k (
        a Integer,
        b Integer,
        c Integer,
      ) -> *{ x () -> (Integer) }) -> 1
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a constructor profile's params, by line breaks", () => {
    expect(() => compileTree(`
      make = (k (
        a Integer
        b Integer
        c Integer
      ) -> *{ x () -> (Integer) }) -> 1
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a use's destructure, by commas", () => {
    expect(() => extract(`
      use (
        :div,
        :span,
        p: para
      ) = "./dom"
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a use's destructure, by line breaks", () => {
    expect(() => extract(`
      use (
        :div
        :span
        p: para
      ) = "./dom"
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a service constraint's params, by commas", () => {
    expect(() => compileTree(`
      T = (svc { get(
        a Integer,
        b Integer,
        c Integer,
      ) -> (r: Integer) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a service constraint's params, by line breaks", () => {
    expect(() => compileTree(`
      T = (svc { get(
        a Integer
        b Integer
        c Integer
      ) -> (r: Integer) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a service constraint's returns, by commas", () => {
    expect(() => compileTree(`
      T = (svc { get(a Integer) -> (
        r: Integer,
        s: Integer,
        t: Text,
      ) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a service constraint's returns, by line breaks", () => {
    expect(() => compileTree(`
      T = (svc { get(a Integer) -> (
        r: Integer
        s: Integer
        t: Text
      ) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a constructor's params, by commas", () => {
    expect(() => compileTree(`
      T = (
        a Integer,
        b Integer,
        c Integer,
      ) -> *{
        @s = () -> a
      }
      @f = () -> 1
    `)).not.toThrow();
  });

  it("a constructor's params, by line breaks", () => {
    expect(() => compileTree(`
      T = (
        a Integer
        b Integer
        c Integer
      ) -> *{
        @s = () -> a
      }
      @f = () -> 1
    `)).not.toThrow();
  });
});

describe("a bracket's separator: commas, then a line break — compile errors", () => {
  it("a term's fields", () => {
    expect(() => compileTree(`
      term Game(
        a: Integer,
        b: Integer
        c: Text
      )
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the fields");
  });

  it("a header's entries", () => {
    expect(() => compileTree(`
      *(
        a: Integer,
        b: Integer
        c: Text
      ) -->
      @f = () -> a
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the header entries");
  });

  it("a call's positional args", () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a + b + c
      @f = () -> g(
        1,
        2
        3
      )
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the args");
  });

  it("a call's named args", () => {
    expect(() => compileTree(`
      g = (a: Integer, b: Integer, c: Integer) -> a + b + c
      @f = () -> g(
        a: 1,
        b: 2
        c: 3
      )
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the args");
  });

  it("a function's params", () => {
    expect(() => compileTree(`
      @f = (
        a Integer,
        b Integer
        c Integer
      ) -> a + b + c
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the params");
  });

  it("a subclass's params", () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{}
      U = T ^ (
        a Integer,
        b Integer
        c: Text
      ) -> *{
        super(a)
        @s = () -> a + b
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the params");
  });

  it('a List', () => {
    expect(() => compileTree(`
      @f = () -> [
        1,
        2
        3
      ]
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the list elements");
  });

  it('a tuple replied', () => {
    expect(() => compileTree(`
      @f = () -> {
        return (
        a: 1,
        b: 2
        c: 3
      )
      }
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the reply fields");
  });

  it('a tuple held', () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (
        1,
        2
        3
      )
        return ...t
      }
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the items");
  });

  it('a tuple as a value', () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a
      @f = () -> g(...(
        1,
        2
        3
      ))
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the items");
  });

  it("a List's destructure", () => {
    expect(() => compileTree(`
      @f = () -> {
        [
        x,
        y
        z
      ] = [1, 2, 3]
        return x + y + z
      }
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the list elements");
  });

  it("a tuple's destructure", () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (1, 2, 3)
        (
        x,
        y
        z
      ) = ...t
        return x + y + z
      }
    `)).toThrow("Expected ',' at the end of the line (line 6): commas separate the names");
  });

  it("a type's slots", () => {
    expect(() => compileTree(`
      @f = () : (
        a: Integer,
        b: Integer
        c: Text
      ) -> {
        return (a: 1, b: 2, c: "x")
      }
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the fields");
  });

  it("a function type's inputs", () => {
    expect(() => compileTree(`
      @f = (g (
        Integer,
        Integer
        Text
      ) -> (Integer)) -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the inputs");
  });

  it("an overload's clauses", () => {
    expect(() => compileTree(`
      sign = (
        0 -> "z",
        1 -> "o"
        (n Integer) -> "m"
      )
      @f = () -> sign(1)
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the clauses");
  });

  it("a function type's outputs", () => {
    expect(() => compileTree(`
      @f = (g (Integer) -> (
        a: Integer,
        b: Integer
        c: Text
      )) -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the outputs");
  });

  it("a constructor profile's params", () => {
    expect(() => compileTree(`
      make = (k (
        a Integer,
        b Integer
        c Integer
      ) -> *{ x () -> (Integer) }) -> 1
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the params");
  });

  it("a use's destructure", () => {
    expect(() => compileTree(`
      use (
        :div,
        :span
        p: para
      ) = "./dom"
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the names");
  });

  it("a service constraint's params", () => {
    expect(() => compileTree(`
      T = (svc { get(
        a Integer,
        b Integer
        c Integer
      ) -> (r: Integer) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the params");
  });

  it("a service constraint's returns", () => {
    expect(() => compileTree(`
      T = (svc { get(a Integer) -> (
        r: Integer,
        s: Integer
        t: Text
      ) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the returns");
  });

  it("a constructor's params", () => {
    expect(() => compileTree(`
      T = (
        a Integer,
        b Integer
        c Integer
      ) -> *{
        @s = () -> a
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the params");
  });
});

describe("a bracket's separator: a line holding several items among lines — compile errors", () => {
  it("a term's fields", () => {
    expect(() => compileTree(`
      term Game(
        a: Integer, b: Integer
        c: Text
      )
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the fields");
  });

  it("a header's entries", () => {
    expect(() => compileTree(`
      *(
        a: Integer, b: Integer
        c: Text
      ) -->
      @f = () -> a
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the header entries");
  });

  it("a call's positional args", () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a + b + c
      @f = () -> g(
        1, 2
        3
      )
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the args");
  });

  it("a call's named args", () => {
    expect(() => compileTree(`
      g = (a: Integer, b: Integer, c: Integer) -> a + b + c
      @f = () -> g(
        a: 1, b: 2
        c: 3
      )
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the args");
  });

  it("a function's params", () => {
    expect(() => compileTree(`
      @f = (
        a Integer, b Integer
        c Integer
      ) -> a + b + c
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the params");
  });

  it("a subclass's params", () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{}
      U = T ^ (
        a Integer, b Integer
        c: Text
      ) -> *{
        super(a)
        @s = () -> a + b
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the params");
  });

  it('a List', () => {
    expect(() => compileTree(`
      @f = () -> [
        1, 2
        3
      ]
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the list elements");
  });

  it('a tuple replied', () => {
    expect(() => compileTree(`
      @f = () -> {
        return (
        a: 1, b: 2
        c: 3
      )
      }
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the reply fields");
  });

  it('a tuple held', () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (
        1, 2
        3
      )
        return ...t
      }
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the items");
  });

  it('a tuple as a value', () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a
      @f = () -> g(...(
        1, 2
        3
      ))
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the items");
  });

  it("a List's destructure", () => {
    expect(() => compileTree(`
      @f = () -> {
        [
        x, y
        z
      ] = [1, 2, 3]
        return x + y + z
      }
    `)).toThrow("Expected ',' at the end of the line (line 4): commas separate the list elements");
  });

  it("a tuple's destructure", () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (1, 2, 3)
        (
        x, y
        z
      ) = ...t
        return x + y + z
      }
    `)).toThrow("Expected ',' at the end of the line (line 5): commas separate the names");
  });

  it("a type's slots", () => {
    expect(() => compileTree(`
      @f = () : (
        a: Integer, b: Integer
        c: Text
      ) -> {
        return (a: 1, b: 2, c: "x")
      }
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the fields");
  });

  it("a function type's inputs", () => {
    expect(() => compileTree(`
      @f = (g (
        Integer, Integer
        Text
      ) -> (Integer)) -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the inputs");
  });

  it("an overload's clauses", () => {
    expect(() => compileTree(`
      sign = (
        0 -> "z", 1 -> "o"
        (n Integer) -> "m"
      )
      @f = () -> sign(1)
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the clauses");
  });

  it("a function type's outputs", () => {
    expect(() => compileTree(`
      @f = (g (Integer) -> (
        a: Integer, b: Integer
        c: Text
      )) -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the outputs");
  });

  it("a constructor profile's params", () => {
    expect(() => compileTree(`
      make = (k (
        a Integer, b Integer
        c Integer
      ) -> *{ x () -> (Integer) }) -> 1
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the params");
  });

  it("a use's destructure", () => {
    expect(() => compileTree(`
      use (
        :div, :span
        p: para
      ) = "./dom"
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the names");
  });

  it("a service constraint's params", () => {
    expect(() => compileTree(`
      T = (svc { get(
        a Integer, b Integer
        c Integer
      ) -> (r: Integer) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the params");
  });

  it("a service constraint's returns", () => {
    expect(() => compileTree(`
      T = (svc { get(a Integer) -> (
        r: Integer, s: Integer
        t: Text
      ) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the returns");
  });

  it("a constructor's params", () => {
    expect(() => compileTree(`
      T = (
        a Integer, b Integer
        c Integer
      ) -> *{
        @s = () -> a
      }
      @f = () -> 1
    `)).toThrow("Expected ',' at the end of the line (line 3): commas separate the params");
  });
});

describe("a bracket's separator: line breaks, then a comma — compile errors", () => {
  it("a term's fields, a trailing comma", () => {
    expect(() => compileTree(`
      term Game(
        a: Integer
        b: Integer
        c: Text,
      )
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the fields");
  });

  it("a header's entries, a trailing comma", () => {
    expect(() => compileTree(`
      *(
        a: Integer
        b: Integer
        c: Text,
      ) -->
      @f = () -> a
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the header entries");
  });

  it("a call's positional args, a trailing comma", () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a + b + c
      @f = () -> g(
        1
        2
        3,
      )
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the args");
  });

  it("a call's named args, a trailing comma", () => {
    expect(() => compileTree(`
      g = (a: Integer, b: Integer, c: Integer) -> a + b + c
      @f = () -> g(
        a: 1
        b: 2
        c: 3,
      )
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the args");
  });

  it("a function's params, a trailing comma", () => {
    expect(() => compileTree(`
      @f = (
        a Integer
        b Integer
        c Integer,
      ) -> a + b + c
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the params");
  });

  it("a subclass's params, a trailing comma", () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{}
      U = T ^ (
        a Integer
        b Integer
        c: Text,
      ) -> *{
        super(a)
        @s = () -> a + b
      }
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the params");
  });

  it('a List, a trailing comma', () => {
    expect(() => compileTree(`
      @f = () -> [
        1
        2
        3,
      ]
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the list elements");
  });

  it('a tuple replied, a trailing comma', () => {
    expect(() => compileTree(`
      @f = () -> {
        return (
        a: 1
        b: 2
        c: 3,
      )
      }
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the reply fields");
  });

  it('a tuple held, a trailing comma', () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (
        1
        2
        3,
      )
        return ...t
      }
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the items");
  });

  it('a tuple as a value, a trailing comma', () => {
    expect(() => compileTree(`
      g = (a Integer, b Integer, c Integer) -> a
      @f = () -> g(...(
        1
        2
        3,
      ))
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the items");
  });

  it("a List's destructure, a trailing comma", () => {
    expect(() => compileTree(`
      @f = () -> {
        [
        x
        y
        z,
      ] = [1, 2, 3]
        return x + y + z
      }
    `)).toThrow("Unexpected ',' (line 6): line breaks separate the list elements");
  });

  it("a tuple's destructure, a trailing comma", () => {
    expect(() => compileTree(`
      @f = () -> {
        ...t = (1, 2, 3)
        (
        x
        y
        z,
      ) = ...t
        return x + y + z
      }
    `)).toThrow("Unexpected ',' (line 7): line breaks separate the names");
  });

  it("a type's slots, a trailing comma", () => {
    expect(() => compileTree(`
      @f = () : (
        a: Integer
        b: Integer
        c: Text,
      ) -> {
        return (a: 1, b: 2, c: "x")
      }
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the fields");
  });

  it("a function type's inputs, a trailing comma", () => {
    expect(() => compileTree(`
      @f = (g (
        Integer
        Integer
        Text,
      ) -> (Integer)) -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the inputs");
  });

  it("an overload's clauses, a trailing comma", () => {
    expect(() => compileTree(`
      sign = (
        0 -> "z"
        1 -> "o"
        (n Integer) -> "m",
      )
      @f = () -> sign(1)
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the clauses");
  });

  it("a function type's outputs, a trailing comma", () => {
    expect(() => compileTree(`
      @f = (g (Integer) -> (
        a: Integer
        b: Integer
        c: Text,
      )) -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the outputs");
  });

  it("a constructor profile's params, a trailing comma", () => {
    expect(() => compileTree(`
      make = (k (
        a Integer
        b Integer
        c Integer,
      ) -> *{ x () -> (Integer) }) -> 1
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the params");
  });

  it("a use's destructure, a trailing comma", () => {
    expect(() => compileTree(`
      use (
        :div
        :span
        p: para,
      ) = "./dom"
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the names");
  });

  it("a service constraint's params, a trailing comma", () => {
    expect(() => compileTree(`
      T = (svc { get(
        a Integer
        b Integer
        c Integer,
      ) -> (r: Integer) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the params");
  });

  it("a service constraint's returns, a trailing comma", () => {
    expect(() => compileTree(`
      T = (svc { get(a Integer) -> (
        r: Integer
        s: Integer
        t: Text,
      ) }) -> *{
        @s = () -> 1
      }
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the returns");
  });

  it("a constructor's params, a trailing comma", () => {
    expect(() => compileTree(`
      T = (
        a Integer
        b Integer
        c Integer,
      ) -> *{
        @s = () -> a
      }
      @f = () -> 1
    `)).toThrow("Unexpected ',' (line 5): line breaks separate the params");
  });
});
