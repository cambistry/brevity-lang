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

// An ordering (`<`, `<=`, `>`, `>=`) is of two numbers, of one type or two, or of two Texts
// (notes/what-orders-2027-01-02.md). Every other pair is refused as it compiles, saying both.
describe('an ordering — operands are checked by type', () => {
  it('an Integer and a Text', () => {
    expect(() => compileTree(`
      @go = (t Text, n Integer) -> { r Boolean = n < t; return r }
    `)).toThrow("'<' orders two numbers or two Texts, got an Integer and a Text");
  });

  it('a Text and an Integer literal', () => {
    expect(() => compileTree(`
      @go = (t Text) -> { r Boolean = t >= 1; return r }
    `)).toThrow("'>=' orders two numbers or two Texts, got a Text and an Integer");
  });

  it('a Boolean and a number', () => {
    expect(() => compileTree(`
      @go = (b Boolean, n Decimal) -> { r Boolean = b > n; return r }
    `)).toThrow("'>' orders two numbers or two Texts, got a Boolean and a Decimal");
  });

  it('two Booleans', () => {
    expect(() => compileTree(`
      @go = (a Boolean, b Boolean) -> { r Boolean = a < b; return r }
    `)).toThrow("'<' orders two numbers or two Texts, got a Boolean and a Boolean");
  });

  it('two Lists', () => {
    expect(() => compileTree(`
      @go = (xs List[Integer], ys List[Integer]) -> { r Boolean = xs < ys; return r }
    `)).toThrow("'<' orders two numbers or two Texts, got a List[Integer] and a List[Integer]");
  });

  it('two Maps', () => {
    expect(() => compileTree(`
      @go = (m Map[Text, Integer]) -> { r Boolean = m <= m; return r }
    `)).toThrow("'<=' orders two numbers or two Texts, got a Map[Text, Integer] and a Map[Text, Integer]");
  });

  it('two values of a term', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = (p Point, q Point) -> { r Boolean = p < q; return r }
    `)).toThrow("'<' orders two numbers or two Texts, got a Point and a Point");
  });

  it('a term and a number', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = (p Point, n Integer) -> { r Boolean = p > n; return r }
    `)).toThrow("'>' orders two numbers or two Texts, got a Point and an Integer");
  });

  it('a union with a member not a number, and a number', () => {
    expect(() => compileTree(`
      @go = (a Integer | Text) -> { r Boolean = a < 3; return r }
    `)).toThrow("'<' orders two numbers or two Texts, got an Integer | Text and an Integer");
  });

  it('two numbers, of one type or two, a union of numbers, or two Texts', () => {
    expect(() => compileTree(`
      @go = (n Integer, d Decimal, w Integer | Float, t Text, u Text) -> {
        r Boolean = n < d and n <= 3 and w < 3 and t < u and t >= "b"
        return r
      }
    `)).not.toThrow();
  });
});
