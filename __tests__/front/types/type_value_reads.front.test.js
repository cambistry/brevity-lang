import { compileTree } from '../helpers.js';

describe('a typed read of a type\'s value — compile errors', () => {
  it('a type it isn\'t and doesn\'t present itself as: its first field is not read', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p Point = Point(3, 4)
        x Integer = p
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Point' presents itself as nothing: its fields are read from its spread, '… = ...p'");
  });

  it('a reply of the type, read as a type it isn\'t', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      C = () -> *{
        @point = {
          return Point(3, 4)
        }
      }
      @go = {
        c = C()
        b Boolean = c.point()
        return b
      }
    `)).toThrow("'b' is declared Boolean, and 'Point' presents itself as nothing: its fields are read from its spread, '… = ...c.point()'");
  });

  it('a type of one field is not read as its field\'s type', () => {
    expect(() => compileTree(`
      term Num(Integer)
      @go = {
        n = Num(1)
        x Integer = n
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Num' presents itself as nothing: its fields are read from its spread, '… = ...n'");
  });

  it('as a type it neither is nor presents itself as', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        as Integer = (lines) -> 1
      }
      @go = {
        ls = Lines("a")
        return ls as Boolean
      }
    `)).toThrow("'ls as Boolean' reads a Lines as a Boolean, and 'Lines' presents itself as 'Integer': its fields are read from its spread, '… = ...ls'");
  });

  it('a presentation does not read its own value as the type it presents', () => {
    expect(() => compileTree(`
      term Area(Integer, Integer) {
        as Integer = (area) -> {
          x Integer = area
          x
        }
      }
      @go = () -> 1
    `)).toThrow("'x' is declared Integer, in the 'as Integer' clause of 'term Area': it would call the clause itself");
  });
});
