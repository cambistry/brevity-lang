import { compileTree } from '../helpers.js';

describe('destructure params — unclaimed source', () => {
  it('without a document, throws', () => {
    expect(() => compileTree(`
      use :Point = "./geometry"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});

describe('destructure params — requires interface', () => {
  it('bare * without remotes throws', () => {
    expect(() => compileTree(`
      use :Point = "./geometry"

      @go = () -->
        p = Point(1, 2)
        return :p
      end @go
    `)).toThrow(/has no type/);
  });

  it('multiple destructures without remotes throws', () => {
    expect(() => compileTree(`
      use :greet, :VERSION = "./service"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });

  it('aliased destructure without remotes throws', () => {
    expect(() => compileTree(`
      use Func: fn = "./service"

      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});

describe('destructure params — validation', () => {
  it('rejects duplicate destructure names across deps', () => {
    expect(() => compileTree(`
      use :foo = "./a"
      use :foo = "./b"

      @go = () -> 1
    `)).toThrow();
  });

  it('bare * without remotes rejects even with destructures', () => {
    expect(() => compileTree(`
      use :greet = "./service"
      @go = () -> 1
    `)).toThrow(/has no type/);
  });
});
