import { compileTree } from '../helpers.js';

// A name declared without a value (\`x Integer\`) is the one-line typed bind at its assignment: its
// value is checked against its type, and it's assigned on every path before any read, in a body, a
// class body and at file level alike (notes/split-declarations-2026-12-17.md).
describe('a split declaration — compile errors', () => {
  it('its value is checked against its type', () => {
    expect(() => compileTree(`
      @f = () -> {
        x Integer
        x = "a"
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is Text");
  });

  it('a tuple isn\'t the declared term', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @f = () -> {
        p Point
        p = (x: 1, y: 2)
        return p.x
      }
    `)).toThrow("Cannot bind 'p Point'");
  });

  it('assigned by a destructure, its slot is checked against its type', () => {
    expect(() => compileTree(`
      pair = () -> (3, "c")
      @f = () -> {
        t Integer
        n, t = pair()
        return t
      }
    `)).toThrow("Cannot bind 't Integer' to 'pair()'");
  });

  it('read before it\'s assigned', () => {
    expect(() => compileTree(`
      @f = () -> {
        x Integer
        y = x + 1
        x = 2
        return y
      }
    `)).toThrow("'x' is read before it's assigned (line 4): a name declared without a value is assigned before any read");
  });

  it('read and never assigned', () => {
    expect(() => compileTree(`
      @f = () -> {
        x Integer
        return x
      }
    `)).toThrow("'x' is read before it's assigned (line 4): a name declared without a value is assigned before any read");
  });

  it('rebound to another type', () => {
    expect(() => compileTree(`
      @f = () -> {
        x Integer
        x = 1
        x = "a"
        return x
      }
    `)).toThrow("Cannot bind 'x' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('at file level, rebound to another type', () => {
    expect(() => compileTree(`
      x Integer
      x = 1
      x = "a"
      @f = () -> x
    `)).toThrow("Cannot bind 'x' to a value that is Text: a rebind keeps the name's type, Integer");
  });

  it('assigned in one branch of an if', () => {
    expect(() => compileTree(`
      @f = (c Boolean) -> {
        x Integer
        if (c) {
          x = 1
        }
        return x
      }
    `)).toThrow("'x' isn't assigned on every path (line 5): a name declared without a value is assigned in the block it's declared in, or as the last statement of each branch of an if there");
  });

  it('assigned in a branch before its last statement', () => {
    expect(() => compileTree(`
      @f = (c Boolean) -> {
        x Integer
        if (c) {
          x = 1
          y = 2
        } else {
          x = 3
        }
        return x
      }
    `)).toThrow("'x' isn't assigned on every path (line 5)");
  });

  it('at file level, read before it\'s assigned', () => {
    expect(() => compileTree(`
      start Integer
      other Integer = start + 1
      start = 40
      @f = () -> other
    `)).toThrow("'start' is read before it's assigned");
  });

  it('at file level, read and never assigned', () => {
    expect(() => compileTree(`
      x Integer
      @go = { return x }
    `)).toThrow("'x' is read before it's assigned (line 3): a name declared without a value is assigned before any read");
  });

  it('in a class body, read and never assigned', () => {
    expect(() => compileTree(`
      K = () -> *{
        x Integer
        @get = { return x }
      }
      @go = {
        k = K()
        return k.get()
      }
    `)).toThrow("'x' is read before it's assigned (line 4): a name declared without a value is assigned before any read");
  });

  it('read in interpolation before it\'s assigned', () => {
    expect(() => compileTree(`
      @f = () -> {
        x Integer
        t = "#{x}"
        x = 1
        return t
      }
    `)).toThrow("'x' is read before it's assigned (line 4): a name declared without a value is assigned before any read");
  });

  it('at file level, its value is checked against its type', () => {
    expect(() => compileTree(`
      start Integer
      start = "a"
      @f = () -> start
    `)).toThrow("Cannot bind 'start Integer' to a value that is Text");
  });
});
