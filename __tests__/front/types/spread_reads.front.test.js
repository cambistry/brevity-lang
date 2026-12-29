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

  it('nor into a tuple written out', () => {
    expect(() => compileTree(`
      term M(m: Integer)
      @go = {
        a = M(m: 2)
        ...b = (...a, n: 1)
        return ...b
      }
    `)).toThrow("'...a' takes a M apart where a tuple is made: a type's value is taken apart by a destructure, '… = ...a', and its names replied (line 5)");
  });
});
