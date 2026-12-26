import { compileTree } from '../helpers.js';

describe('type destructure — compile errors', () => {
  it('a type\'s value is destructured only from its spread', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        x, y = p
        return result: x
      }
    `)).toThrow("'p' is a Point, not a tuple: a type's value is destructured from its spread, '… = ...p'");
  });

  it('one name takes a type of one positional field: not several', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        (x) = ...p
        return result: x
      }
    `)).toThrow("Arity mismatch: '(x) = ...p' takes one positional field, and 'Point' has 2 positional fields: 'x, _ = ...p' or 'x, ... = ...p' takes the first");
  });

  it('every positional field is accounted for', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer, Integer)
      @go = {
        p = Point(1, 2, 3)
        x, y = ...p
        return result: x
      }
    `)).toThrow("Arity mismatch: 'Point' has 3 positional fields, and this destructure of '...p' takes 2");
  });

  it('... ends a destructure', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        x, ..., y = ...p
        return result: x
      }
    `)).toThrow("'...' ends a destructure: it takes what the names before it leave");
  });

  it('rejects positional destructure with more locals than fields', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        x, y, z = ...p
        return result: 1
      }
    `)).toThrow();
  });

  it('rejects positional destructure of a named field', () => {
    expect(() => compileTree(`
      term Pair(x: Integer, y: Integer)
      @go = {
        p = Pair(x: 1, y: 2)
        (a, b) = ...p
        return result: 1
      }
    `)).toThrow("Arity mismatch: 'Pair' has 0 positional fields, and this destructure of '...p' takes 2");
  });

  it('rejects named destructure of a positional field', () => {
    expect(() => compileTree(`
      term Point(Integer, y: Integer)
      @go = {
        p = Point(1, y: 2)
        :x = ...p
        return result: 1
      }
    `)).toThrow("Type 'Point' has no field 'x'");
  });

  it('rejects named destructure of an undeclared field', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        :z = ...p
        return result: 1
      }
    `)).toThrow();
  });

  it('named, without the spread, is refused', () => {
    expect(() => compileTree(`
      term Pair(a: Integer, b: Integer)
      @f = {
        p = Pair(a: 4, b: 5)
        :a, :b = p
        return a
      }
    `)).toThrow("'p' is a Pair, not a tuple: a type's value is destructured from its spread, '… = ...p'");
  });

  it('mixed, without the spread, is refused', () => {
    expect(() => compileTree(`
      term Mixed(Integer, label: Text)
      @f = {
        m = Mixed(7, label: "seven")
        count, :label = m
        return count
      }
    `)).toThrow("'m' is a Mixed, not a tuple: a type's value is destructured from its spread, '… = ...m'");
  });

  it('inside its type, without the spread, is refused', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer) {
        as Integer = (p) -> {
          x, y = p
          x + y
        }
      }
      @f = () -> 1
    `)).toThrow("'p' is a Point, not a tuple: a type's value is destructured from its spread, '… = ...p'");
  });

  it('a cell, without the spread, is refused', () => {
    expect(() => compileTree(`
      term Pair(a: Integer, b: Integer)
      pr = Pair(a: 4, b: 5)
      @f = {
        :a, :b = pr
        return a
      }
    `)).toThrow("'pr' is a Pair, not a tuple: a type's value is destructured from its spread, '… = ...pr'");
  });

  it('at file level, without the spread, is refused', () => {
    expect(() => compileTree(`
      term Pair(a: Integer, b: Integer)
      pr = Pair(a: 4, b: 5)
      a: fa Integer, b: fb Integer = pr
      @f = () -> fa
    `)).toThrow("'pr' is a Pair, not a tuple: a type's value is destructured from its spread, '… = ...pr'");
  });
});
