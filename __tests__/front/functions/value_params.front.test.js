import { compileTree } from '../helpers.js';

describe('a clause that matches a value — its document and errors', () => {
  it('its values are of one type, and null', () => {
    expect(() => compileTree(`
      f = (k: "a" | 1) -> 1
      @go = () -> { v Integer = f(k: "a"); return v }
    `)).toThrow("A param's values are of one type, and null: here Text and Integer (line 2)");
  });

  it('it takes no default', () => {
    expect(() => compileTree(`
      f = (k: "a" = "b") -> 1
      @go = () -> { v Integer = f(k: "a"); return v }
    `)).toThrow("A param's value is matched, so it takes no default (line 2)");
  });

  it("a written type is checked against both a value clause's reply and the clause it's folded into", () => {
    expect(() => compileTree(`
      f (Integer) -> (Text) = (0 -> "z", (n Integer) -> n)
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text | Integer)");
  });

  it("a value clause's reply is checked against a written type", () => {
    expect(() => compileTree(`
      f (Integer) -> (Text) = (0 -> 5, (n Integer) -> "n")
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer | Text)");
  });

  it("a written type is checked against each branch of an if replied", () => {
    expect(() => compileTree(`
      f (Integer) -> (Text) = (n Integer) -> if (n == 0) "z" else n
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Integer) -> (Text | Integer)");
  });

  it('a name typed by the call takes both replies', () => {
    expect(() => compileTree(`
      f = (0 -> "z", (n Integer) -> n)
      @go = (n Integer) -> {
        t Text = f(n)
        return t
      }
    `)).toThrow("Cannot bind 't Text' to 'f()' — it can return Text | Integer. Annotate 't Text | Integer', or coerce: 't Text = f() as Text'");
  });

  it('a default is written with =', () => {
    expect(() => compileTree(`
      f = (k: "a") -> k
      @go = () -> { v Text = f(); return v }
    `)).toThrow();
  });
});
