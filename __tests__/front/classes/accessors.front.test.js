import { compileTree } from '../helpers.js';

describe('published params — compilation', () => {
  it('an unpublished param has no accessor', () => {
    expect(() => compileTree(`
      T = (a Integer) -> *{ @x = () -> 1 }
      @test = { t = T(1); a Integer = t.a(); return result: a }
    `)).toThrow(/'T' has no method 'a'/);
  });

  it('an accessor reply is positional, not named', () => {
    expect(() => compileTree(`
      T = (@a Integer) -> *{ @x = () -> 1 }
      @test = { t = T(1); :a Integer = t.a(); return result: a }
    `)).toThrow(/Cannot destructure 'a' from 't.a\(\)'.*write 'a Integer = t.a\(\)'/);
  });

  it('a published param and a handler cannot share a name', () => {
    expect(() => compileTree(`
      T = (@val Integer) -> *{ @val = () -> result: 999 }
      @test = () -> 1
    `)).toThrow(/'@val' is both a published param and a handler of 'T'/);
  });

  it('a function param cannot be published', () => {
    expect(() => compileTree(`
      f = (@a Integer) -> { a }
      @test = () -> 1
    `)).toThrow(/Cannot publish param 'a' of a function/);
  });

  it('a handler param cannot be published', () => {
    expect(() => compileTree(`
      @test = (@a Integer) -> { a }
    `)).toThrow(/Cannot publish param 'a' of a function/);
  });
});
