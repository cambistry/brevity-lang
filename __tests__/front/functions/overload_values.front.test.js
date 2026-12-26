import { compileTree } from '../helpers.js';

describe('an overload as a value — compile errors', () => {
  it('bound to a function-typed name, a group has a clause that takes and gives the type', () => {
    expect(() => compileTree(`
      f (Integer) -> (Text) = (0 -> 1, else -> 2)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer), (...Anything) -> (Integer)");
  });

  it('in a body too', () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        k (Integer) -> (Text) = ((s Text) -> "a", (t Text, u Text) -> "b")
        return k(n)
      }
    `)).toThrow("'k' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Text) -> (Text), (Text, Text) -> (Text)");
  });

  it('at file level, each clause is checked against the type, a value head\'s too', () => {
    expect(() => compileTree(`
      f (Text) -> (Text) = (0 -> "z", (n Integer) -> "n")
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Text) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text)");
  });

  it('in a body, the same', () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        f (Text) -> (Text) = (0 -> "z", (m Integer) -> "n")
        return f(n)
      }
    `)).toThrow("'f' is declared (Text) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text)");
  });

  it('a cell\'s group, at file level and in a body, is checked against its type', () => {
    expect(() => compileTree(`
      c *(Integer) -> (Text) = (0 -> 1, else -> 2)
      @go = (n Integer) -> c(n)
    `)).toThrow("'c' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer), (...Anything) -> (Integer)");
  });

  it('a cell\'s function in a body too', () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        c *(Integer) -> (Text) = (m Integer) -> 1
        return c(n)
      }
    `)).toThrow("'c' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });

  it('is passed for a function type only where one of its clauses takes its args', () => {
    expect(() => compileTree(`
      f = (n Integer) -> "n"
      f << (s Text) -> 2
      apply = (h (Boolean) -> (Integer), b Boolean) -> h(b)
      @go = (b Boolean) -> apply(&f, b)
    `)).toThrow("'apply()' positional arg 1: '((Integer) -> (Text), (Text) -> (Integer))' is not assignable to '(Boolean) -> (Integer)'");
  });

  it('is passed for a function type only where that clause gives what it gives', () => {
    expect(() => compileTree(`
      f = (n Integer) -> "n"
      apply = (h (Integer) -> (Integer), n Integer) -> h(n)
      @go = (n Integer) -> apply(&f, n)
    `)).toThrow("'apply()' positional arg 1: '(Integer) -> (Text)' is not assignable to '(Integer) -> (Integer)'");
  });
});
