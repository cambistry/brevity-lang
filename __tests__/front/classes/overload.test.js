import { compileTree } from '../helpers.js';

describe('constructor overload — compilation', () => {
  it('duplicate = on same constructor name is a redefinition error', () => {
    expect(() => compileTree(`
      Box = (value Integer) -> *{
        @get = () -> result: value
      }
      Box = (label Text) -> *{
        @get = () -> result: 0
      }
      @test = () -> 1
    `)).toThrow();
  });

  it('<< without prior = is an error', () => {
    expect(() => compileTree(`
      Box << (value Integer) -> *{
        @get = () -> result: value
      }
      @test = () -> 1
    `)).toThrow();
  });
});

describe('constructor overload — lineal form — compilation', () => {
  it('lineal duplicate = on same constructor is a redefinition error', () => {
    expect(() => compileTree(`
      Box = *(
        value Integer
      ) -->
        @get = () -> result: value
      end Box

      Box = *(
        label Text
      ) -->
        @get = () -> result: 0
      end Box

      @test = () -> 1
    `)).toThrow();
  });
});

describe('constructor optional args — compilation', () => {
  it('a literal where a param goes is a value, which a class\'s params match none of', () => {
    expect(() => compileTree(`
      C = (label: "hi") -> *{
        @get = () -> result: label
      }
      @test = { c = C(); :result = c.get(); return :result as Text }
    `)).toThrow("'C': a class's params match no values; a default is written 'label: = …'");
  });
});
