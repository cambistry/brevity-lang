import { compileTree } from '../helpers.js';

describe('XML tags — compilation', () => {
  it('class with positional params is a compiler error', () => {
    expect(() => compileTree(`
      Point = (x Integer, y Integer) -> *{
        @get = () -> result: x
      }
      @test = {
        p = <Point x={1} y={2} />
        :result Integer = p.get()
        return :result
      }
    `)).toThrow(/positional/i);
  });

  it('non-class name is a compiler error', () => {
    expect(() => compileTree(`
      fn = (a: Integer) -> { a }
      @test = {
        result Integer = <fn a={5} />
        return :result
      }
    `)).toThrow();
  });
});
