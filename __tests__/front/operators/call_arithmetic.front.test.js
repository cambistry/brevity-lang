import { compileTree } from '../helpers.js';

describe('arithmetic on call results nothing types', () => {
  it('a function replying arithmetic on its `Anything` param is refused', () => {
    expect(() => compileTree(`
      same = (x Anything) -> x
      sum = { return same(9223372036854775807) + same(1) }
      @passedBack = {
        x Integer = sum()
        return x
      }
    `)).toThrow("Reply/return expression requires a type annotation — use 'expr as Type'");
  });
});

// Arithmetic takes numbers; `+` also joins two Texts or two Lists. A value known to
// be something else is an error; an unknown type is accepted.
describe('arithmetic — operands are checked by type', () => {
  it('a Boolean operand', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> { m Integer = n + true; return m }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got an Integer and a Boolean");
  });

  it('a Text and a number', () => {
    expect(() => compileTree(`
      @f = (a Text, n Integer) -> { c Text = a + n; return c }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Text and an Integer");
  });

  it("'-' on Text", () => {
    expect(() => compileTree(`
      @f = (a Text, b Text) -> { c Text = a - b; return c }
    `)).toThrow("'-' takes numbers, got a Text");
  });

  it('an element in reduce typed by its slot', () => {
    expect(() => compileTree(`
      xs *List[Integer] = [1]
      @f = { r Integer = reduce(0, xs) (acc, x) -> { acc + Text.size(x) }; return r }
    `)).toThrow("'Text.size' takes a Text, got an Integer");
  });
});

describe('a reply\'s arithmetic of an unknown type — compile errors', () => {
  it('a named field says its type', () => {
    expect(() => compileTree(`
      g *Function = (x Integer) -> x + 1
      @go = { return r: g(1) + 10 }
    `)).toThrow("Reply/return field 'r: ...' requires a type annotation — use 'r: expr as Type'");
  });

  it('a lambda local\'s reply is bound as its type', () => {
    expect(() => compileTree(`
      @go = {
        g = (x Integer) -> x + 1
        t Text = g(1)
        return 1
      }
    `)).toThrow("Cannot bind 't Text' to 'g()' — it can return Integer. Annotate 't Integer', or coerce: 't Text = g() as Text'");
  });

  it('a positional one says its type', () => {
    expect(() => compileTree(`
      g *Function = (x Integer) -> x + 1
      @go = { return g(1) + 10 }
    `)).toThrow("Reply/return expression requires a type annotation — use 'expr as Type'");
  });
});
