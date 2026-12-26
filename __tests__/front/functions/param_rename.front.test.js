import { compileTree } from '../helpers.js';

describe('named param — rename', () => {
  it('a lone name, no such type, is a local with no type: refused', () => {
    expect(() => compileTree(`
      generic = (key: k) -> { k * 2 }
      @generic = { r Integer = generic(key: 21); return result: r }
    `)).toThrow("Param 'k' of 'generic' needs a type");
  });

  it('a public handler rename needs a type', () => {
    expect(() => compileTree('@f = (a: b) -> b\n')).toThrow(/Public function param 'a: b' requires a type annotation/);
  });
});

describe('named param — a misspelt type', () => {
  it('reads as a rename; using the key says so', () => {
    expect(() => compileTree(`
      f = (limit: Intger) -> { limit + 1 }
      @test = () -> 1
    `)).toThrow(/'Intger' is not declared or imported, so 'limit: Intger' names the param's local 'Intger' and leaves 'limit' unbound/);
  });
});

describe('type names are reserved', () => {
  it('a param may not share the name of a built-in', () => {
    expect(() => compileTree(`
      f = (Integer Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a :: type', () => {
    expect(() => compileTree(`
      term Point(Integer)
      f = (Point Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a class', () => {
    expect(() => compileTree(`
      Box = () -> *{ @x = () -> 1 }
      f = (Box Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a named param', () => {
    expect(() => compileTree(`
      term Point(Integer)
      f = (Point: Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a rename local', () => {
    expect(() => compileTree(`
      term Point(Integer)
      f = (p: Point Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a header binding is a type in scope', () => {
    expect(() => compileTree(`
      use Thing = "./thing"
      f = (Thing Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/Param 'Thing' has the name of a type in scope/);
  });
});

describe('single name in parens', () => {
  it('alone, it is the type: `key: (k)` is a named param typed `(k)`', () => {
    expect(() => compileTree('f = (key: (k)) -> { key }\n@test = () -> 1\n')).toThrow("'k' is not a type");
  });
});
