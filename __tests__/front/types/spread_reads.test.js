import { compileTree } from '../helpers.js';

describe('a spread read — compile errors', () => {
  it('one name takes the one positional field: not one of several', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(3, 4)
        x = ...p
        return x
      }
    `)).toThrow("Arity mismatch: 'x = ...p' takes one positional field, and 'Point' has 2 positional fields: 'x, _ = ...p' or 'x, ... = ...p' takes the first");
  });

  it('a scalar has no fields to spread', () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        t Text = ...n
        return t
      }
    `)).toThrow("'...n' reads a value's fields, and an Integer has none");
  });

  it('is what a bind or a destructure binds, and no other value', () => {
    expect(() => compileTree(`
      term Count(Integer)
      @go = {
        c = Count(3)
        x = 1 + ...c
        return x
      }
    `)).toThrow("'...c' reads a value's fields as a bind or a destructure takes them");
  });

  it('a type\'s value is not spread into a reply', () => {
    expect(() => compileTree(`
      term M(m: Integer)
      @go = {
        a = M(m: 2)
        return ...a, n: 1
      }
    `)).toThrow("'...a' takes a M apart where a tuple is made: a type's value is taken apart by a destructure, '… = ...a', and its names replied");
  });

  it('a param of a type\'s value, the same', () => {
    expect(() => compileTree(`
      term M(m: Integer)
      both = (a M) -> {
        return ...a, n: 1
      }
      @go = () -> {
        :m Integer, :n Integer = both(M(m: 2))
        return :m, :n
      }
    `)).toThrow("'...a' takes a M apart where a tuple is made");
  });

  it('nor into a tuple written out', () => {
    expect(() => compileTree(`
      term M(m: Integer)
      @go = {
        a = M(m: 2)
        ...b = (...a, n: 1)
        return b
      }
    `)).toThrow("'...a' takes a M apart where a tuple is made: a type's value is taken apart by a destructure, '… = ...a', and its names replied (line 5)");
  });
});
