import { compileTree } from '../helpers.js';

describe('subclasses — super arg types — compilation', () => {
  it('an arg of the wrong type for the parent\'s param is a compiler error', () => {
    expect(() => compileTree(`
      T = (a: Decimal) -> *{}
      U = T ^ (a: Text) -> *{ super(a: a) }
      @test = () -> 1
    `)).toThrow();
  });
});

describe('subclasses — accessor type override rejected — compilation', () => {
  it('overriding a published param with a different type is a compiler error', () => {
    expect(() => compileTree(`
      T = (@b: Integer) -> *{}
      U = T ^ *{ @b = { "b" } }
      @test = () -> 1
    `)).toThrow(/cannot change type of inherited accessor '@b'/);
  });
});

describe('subclasses — public function type override rejected — compilation', () => {
  it('overriding public function with different return type is a compiler error', () => {
    expect(() => compileTree(`
      T = () -> *{ @a = { 1 } }
      U = T ^ *{ @a = { "one" } }
      @test = () -> 1
    `)).toThrow();
  });
});

describe('subclasses — private function access — compilation', () => {
  it('subclass cannot access superclass private function', () => {
    expect(() => compileTree(`
      T = () -> *{ #x = { 1 }; @a = { #x() } }
      U = T ^ *{ @b = { #x() } }
      @test = () -> 1
    `)).toThrow();
  });
});

describe('subclasses — ^ forms — compilation', () => {
  it('a custom type is not a parent', () => {
    expect(() => compileTree(`
      term Point(Integer, Integer)
      U = Point ^ *{}
      @test = () -> 1
    `)).toThrow(/In 'U', 'Point' is a type, not a class/);
  });

  it('an unknown parent is an error', () => {
    expect(() => compileTree(`
      U = Nope ^ *{}
      @test = () -> 1
    `)).toThrow(/In 'U', 'Nope' is not a class in scope/);
  });

  it('after a class, ^ takes a layer', () => {
    expect(() => compileTree(`
      A = () -> *{}
      D = A ^ "x"
      @test = () -> 1
    `)).toThrow("In 'D', 'A' is a class, so each '^' after it takes a layer: a parent class, a constructor ('*{ … }', '(params) -> *{ … }', '*(params) -->') or a singleton ('{ … }', '-->')");
  });

  it('after a class, each ^ takes a layer', () => {
    expect(() => compileTree(`
      A = () -> *{}
      B = () -> *{}
      D = A ^ B ^ 2
      @test = () -> 1
    `)).toThrow("In 'D', 'A' is a class, so each '^' after it takes a layer: a parent class, a constructor ('*{ … }', '(params) -> *{ … }', '*(params) -->') or a singleton ('{ … }', '-->')");
  });

  it('++ is not an operator', () => {
    expect(() => compileTree(`
      A = () -> *{}
      D = A ++ *{}
      @test = () -> 1
    `)).toThrow();
  });

  it('a chain of names whose head is not a class, or a value, is an error', () => {
    expect(() => compileTree(`
      D = Nope ^ Other
      @test = () -> 1
    `)).toThrow();
  });
});
