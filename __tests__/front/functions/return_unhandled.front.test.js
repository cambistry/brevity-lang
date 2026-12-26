import { compileTree } from '../helpers.js';

describe('a clause that declines — compile errors', () => {
  it('nothing it does comes before it', () => {
    expect(() => compileTree(`
      total *Integer = 0
      @add! = (n Integer) -> {
        total <- n
        if n < 0 { return unhandled }
      }
    `)).toThrow("'add!': 'return unhandled' comes before anything the clause does: here a write, a send or a '!' call is before it");
  });

  it('it is in the clause, not in a function inside it', () => {
    expect(() => compileTree(`
      @f = (xs List[Integer]) -> {
        ys List[Integer] = over(xs) (x) -> {
          if x < 0 { return unhandled }
          x
        }
        ys
      }
    `)).toThrow("'f': 'return unhandled' declines a clause, so it is in a clause's body, not in a function inside it");
  });

  it("a later clause's fit is known from the types", () => {
    expect(() => compileTree(`
      @f = (n Integer | Text) -> {
        if n == 0 { return unhandled }
        "a"
      }
      @f << (n Integer) -> "b"
    `)).toThrow("'f': 'return unhandled' tries the clauses after it, and whether clause 2 takes the call can't be known: 'n' is Integer | Text, and the clause takes Integer");
  });

  it('a silent function has none', () => {
    expect(() => compileTree(`
      @f. = (n Integer) -> {
        if n < 0 { return unhandled }
      }
    `)).toThrow("'@f.' is silent — 'return' takes no value");
  });
});
