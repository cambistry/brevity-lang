import { compileTree } from '../helpers.js';

describe('remote reply carrying only a field named like the local — not a single value', () => {
  it('x T = r.m() is a compile error, since the doc shows only a named field', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{
        get () -> (Integer)
        pair () -> (x: Integer)
      }
      t = Thing(a: 5)
      @go = { x Integer = t.pair(); return a1: x }
    `)).toThrow(/returns only named fields \(x\)/);
  });

  it('x = r.m() (untyped) is refused', () => {
    expect(() => compileTree(`
      use Thing = "./thing" as (a: Integer) -> *{
        pair () -> (x: Integer)
      }
      t = Thing(a: 5)
      @go = { x = t.pair(); return a1: x }
    `)).toThrow("'x' needs a type: nothing gives its value one. Write it: 'x T = …'");
  });
});
