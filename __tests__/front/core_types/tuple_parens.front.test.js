import { compileTree } from '../helpers.js';

// A tuple shape types no bound name: a param, a local, a cell, an interface's param or a union's
// member, positional or named, nor a call's reply bound by `as`. A one-slot shape is its slot's
// type.
describe('a name typed by a tuple shape — compile errors', () => {
  const refused = "a name isn't typed by a tuple shape, which types a function's args and reply";

  it('a param', () => {
    expect(() => compileTree(`
      sum = (o (Integer, Integer)) -> 1
      @f = { return sum(1) }
    `)).toThrow(refused);
  });

  it('a named param', () => {
    expect(() => compileTree(`
      @f = (o (k: Integer)) -> 1
    `)).toThrow(refused);
  });

  it('a local', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        o (Integer, Integer) = (n, n + 1)
        return 1
      }
    `)).toThrow(refused);
  });

  it('a member of a union', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        o (Integer, k: Integer) | null = null
        return 1
      }
    `)).toThrow(refused);
  });

  it('a cell', () => {
    expect(() => compileTree(`
      o *(Integer, Integer) = (1, 2)
      @f = { return 1 }
    `)).toThrow(refused);
  });

  it("an interface's param", () => {
    expect(() => compileTree(`
      use Sink = "Sink" as { take (o: (Integer, Integer)) -> () }
      @f = { return 1 }
    `)).toThrow(refused);
  });

  it("a call's reply bound by as: a bind takes one value", () => {
    expect(() => compileTree(`
      two = () -> (1, 2)
      @f = {
        x = two() as (Integer, Integer)
        return ...x
      }
    `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
  });
});

// A term is nominal: a tuple of its shape is not one. A tuple standing as an arg spreads into the
// call's args (notes/tuple-is-no-type-2026-12-23.md).
describe('a tuple passed to a term param — compile errors', () => {
  it('written in the call', () => {
    expect(() => compileTree(`
      term Keyed(Integer, n: Integer)
      g = (o Keyed) -> 1
      @f = { return g((1, n: 2)) }
    `)).toThrow("'g()' call doesn't match any function signature: (Keyed). Got 1 positional, named: n.");
  });
});
