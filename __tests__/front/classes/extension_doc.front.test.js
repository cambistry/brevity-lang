import { compileTree } from '../helpers.js';

describe('the override table — compile errors', () => {
  it('another arity', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        h = (x Integer) -> x
      }
      B = A ^ {
        h = (x Integer, y Integer) -> x + y
      }
      @go = () -> 1
    `)).toThrow("'h' in the class block of 'B' takes 2 args, and in the class block of 'A', which it extends, 1");
  });

  it("another param's type", () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        h = (x Integer) -> x
      }
      B = A ^ {
        h = (x Text) -> 1
      }
      @go = () -> 1
    `)).toThrow("'h' in the class block of 'B': its arg 1 is a Text, and in the class block of 'A', which it extends, a Integer");
  });

  it('another reply type', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        @f = () -> 1
      }
      B = A ^ {
        @f = () -> "one"
      }
      @go = () -> 1
    `)).toThrow("'@f' in the class block of 'B' replies (Text), and in the class block of 'A', which it extends, (Integer)");
  });

  it('a cell redeclared as a function', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        count *Integer = 10
      }
      B = A ^ {
        count = () -> 1
      }
      @go = () -> 1
    `)).toThrow("'count' in the class block of 'B' is a function, and in the class block of 'A', which it extends, 'count' is a cell");
  });

  it('a function redeclared as a cell', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        h = (x Integer) -> x
      }
      B = A ^ {
        h *Integer = 1
      }
      @go = () -> 1
    `)).toThrow("'h' in the class block of 'B' is a cell, and in the class block of 'A', which it extends, 'h' is a function");
  });

  it('a cell of another type', () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        count *Integer = 10
      }
      B = A ^ {
        count *Text = "x"
      }
      @go = () -> 1
    `)).toThrow("'count' in the class block of 'B' is a Text, and in the class block of 'A', which it extends, a Integer");
  });

  it("an instance's override with another arity", () => {
    expect(() => compileTree(`
      T = () -> *{
        step = (x Integer) -> x
      }
      U = T ^ *{
        super()
        step = (x Integer, y Integer) -> x
      }
      @go = () -> 1
    `)).toThrow("'step' in 'U' takes 2 args, and in 'T', which it extends, 1");
  });

  it("an instance's override with another param type", () => {
    expect(() => compileTree(`
      T = () -> *{
        step = (x Integer) -> x
      }
      U = T ^ *{
        super()
        step = (x Text) -> 1
      }
      @go = () -> 1
    `)).toThrow("'step' in 'U': its arg 1 is a Text, and in 'T', which it extends, a Integer");
  });

  it("an instance's cell redeclared as a function", () => {
    expect(() => compileTree(`
      T = () -> *{
        count *Integer = 0
      }
      U = T ^ *{
        super()
        count = () -> 1
      }
      @go = () -> 1
    `)).toThrow("'count' in 'U' is a function, and in 'T', which it extends, 'count' is a cell");
  });

  it("an instance's cell of another type", () => {
    expect(() => compileTree(`
      T = () -> *{
        count *Integer = 0
      }
      U = T ^ *{
        super()
        count *Text = "x"
      }
      @go = () -> 1
    `)).toThrow("'count' in 'U' is a Text, and in 'T', which it extends, a Integer");
  });
});

// A subclass's block always has a base: its parent's, empty when the parent has none.
describe('an empty base — compile errors', () => {
  it('super in it names nothing the parent block defines', () => {
    expect(() => compileTree(`
      T = () -> *{}
      U = T ^ *{} ^ {
        @f = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@f' of the class block of 'U': the class block of 'T' has no public 'f' — 'T' has no class block");
  });

  it('nor does base::', () => {
    expect(() => compileTree(`
      T = () -> *{}
      U = T ^ *{} ^ {
        @f = () -> base::k
      }
      @go = () -> 1
    `)).toThrow("'base::k' in the class block of 'U': the class block of 'T' has no protected 'k' — 'T' has no class block");
  });

  it("as super in a block that doesn't define the name", () => {
    expect(() => compileTree(`
      A = () -> *{} ^ {
        @f = () -> 1
      }
      B = A ^ {
        @g = () -> super
      }
      @go = () -> 1
    `)).toThrow("'super' in '@g' of the class block of 'B': the class block of 'A' has no public 'g'");
  });
});
