import { compileTree } from '../helpers.js';

it('public multi-line braced explicit return', () => {
  expect(() => compileTree('@f = (a) -> { b Integer = a + 1\n return a }\n')).toThrow();
  expect(() => compileTree('@f = (a, b) -> { c Integer = a + b\n return c }\n')).toThrow();
});

it('public multi-line braced implicit return', () => {
  expect(() => compileTree('@f = (a) -> { b Integer = a + 1\n a }\n')).toThrow();
  expect(() => compileTree('@f = (a, b) -> { c Integer = a + b\n c }\n')).toThrow();
});

describe('delimited form — compilation', () => {
  it('public single expression', () => {
    expect(() => compileTree('@f = (a) -> a\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:) -> a\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a: b) -> b\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> a + 1\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> (a + 1) as Integer\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> a + b\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> (a + b) as Integer\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:, b:) -> a + b\n')).toThrow(/requires a type annotation/);
  });

  it('public braced explicit return', () => {
    expect(() => compileTree('@f = (a) -> { return a }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:) -> { return a }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a: b) -> { return b }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> { return a + 1 }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> { return (a + 1) as Integer }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> { return a + b }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> { return (a + b) as Integer }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:, b:) -> { return a + b }\n')).toThrow(/requires a type annotation/);
  });

  it('public braced implicit return', () => {
    expect(() => compileTree('@f = (a) -> { a }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:) -> { a }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a: b) -> { b }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> { a + 1 }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a) -> { (a + 1) as Integer }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> { a + b }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a, b) -> { (a + b) as Integer }\n')).toThrow(/requires a type annotation/);
    expect(() => compileTree('@f = (a:, b:) -> { a + b }\n')).toThrow(/requires a type annotation/);
  });
});

describe('delimited form — valid forms', () => {
  it('rejects type annotation after closing brace: fn = (a Integer) -> { a + 1 } : Integer', () => {
    expect(() => compileTree(`
      @go = () -->
        fn = (a Integer) -> { a + 1 } : Integer
        result Integer = fn(5)
        return :result
      end @go
    `)).toThrow();
  });
});

describe('delimited form — invalid forms', () => {
  it('arrow after closing brace is not legal: fn = (a Integer) -> { ... } -> :result', () => {
    expect(() => compileTree(`
      @go = () -->
        fn = (a Integer) -> { a + 1 } -> :result
        return :result
      end @go
    `)).toThrow();
  });

  it('invalid: lineal sigil params on one line should fail', () => {
    expect(() => compileTree('@test = :x Integer = () -> :x\n')).toThrow();
  });

  it('invalid: single-line body without parens or braces should fail', () => {
    expect(() => compileTree('@test = x Integer = 42 -> :x\n')).toThrow();
  });

  it('invalid: single-line state mutation without parens or braces should fail', () => {
    expect(() => compileTree('x *Integer = 0\n@inc = x <- x + 1 -> :x\n')).toThrow();
  });
});
