import { compileTree } from '../helpers.js';

describe('overloads in parens — compile errors', () => {
  it('a function calling one whose clause writes writes too', () => {
    expect(() => compileTree(`
      total *Integer = 0
      @bump = (v Integer) -> v |> (0 -> 0, (x Integer) -> {
        total <- total + x
        return x
      })
    `)).toThrow("'@bump' writes (a clause of an overload in parens), so it must be named '@bump!' or '@bump.'");
  });

  it('else comes last', () => {
    expect(() => compileTree(`
      @g = (k Text) -> k |> (
        else -> 1
        "a" -> 2
      )
    `)).toThrow("In an overload, 'else' is the last clause: it takes any args, so the ones after it can never match");
  });

  it('a clause after one whose union takes its type can never match', () => {
    expect(() => compileTree(`
      f = (
        (x Integer | Text) -> "either"
        (x Integer) -> "int"
      )
    `)).toThrow('In an overload, clause 2 can never match: clause 1 before it takes every call it does');
  });

  it('an overload holds only functions: a value beside a pattern is an error', () => {
    expect(() => compileTree(`
      f = (
        0 -> "zero"
        "none"
      )
    `)).toThrow("Every entry of an overload is a clause: 'head -> value'");
  });

  it('a clause no earlier one leaves a call to can never match', () => {
    expect(() => compileTree(`
      f = (
        x -> 1
        0 -> 2
      )
    `)).toThrow('In an overload, clause 2 can never match: clause 1 before it takes every call it does');
  });

  it('a name no other head types is a param of no type', () => {
    expect(() => compileTree(`
      one = ((0, y) -> y, else -> 0)
      @g = (a Integer, b Integer) -> one(a, b)
    `)).toThrow("Param 'y' of 'one' needs a type: a function's params are written. Write it: 'y T', or 'y Anything'");
  });

  it('an argument a condition alone stands for, with no head to type it, is named by its place', () => {
    expect(() => compileTree(`
      f = (
        (t > 5) -> 1
        x, y -> 2
      )
    `)).toThrow("Argument 1 of the overload 'f' needs a type, and no head for it has one: write it on a head, '(x T) -> …'");
  });

  it('an overload in parens a call doesn\'t fit is named by its form', () => {
    expect(() => compileTree(`
      @g = (a Integer) -> a |> ((0, y Integer) -> y, (1, y Integer) -> 1)
    `)).toThrow('An overload in parens doesn\'t match any function signature: (Integer, Integer). Got 1 positional.');
  });

  it('an argument of an overload in parens given another type is named by its place', () => {
    expect(() => compileTree(`
      @g = (a Text) -> a |> (0 -> 1, 1 -> 2)
    `)).toThrow("the overload passes its argument 1 a Text, which isn't an Integer");
  });

  it('with a condition head, the clauses take one number of arguments', () => {
    expect(() => compileTree(`
      @g = (t Integer) -> {
        f = (
          (t > 5) -> 1
          0 -> 2
          (x Integer, y Integer) -> 3
        )
        return f(1)
      }
    `)).toThrow('An overload with a condition head takes one number of arguments in every clause: here 1 and 2');
  });

  it('a Boolean is matched with if/else', () => {
    expect(() => compileTree(`
      @g = (b Boolean) -> b |> (
        true -> 1
        else -> 0
      )
    `)).toThrow('A Boolean is matched with if/else');
  });

  // A group of lambdas alone is an overload wherever it stands, never a tuple of them.
  describe('a group of lambdas is an overload wherever it stands: a clause the one before takes is never reached', () => {
    const anyFirst = 'In an overload, clause 2 can never match: clause 1 before it takes every call it does';

    it('bound at file level', () => {
      expect(() => compileTree(`
        both = ((x Integer) -> x + 1, (y Integer) -> y * 2)
        @f = (n Integer) -> both(n)
      `)).toThrow(anyFirst);
    });

    it('bound in a body', () => {
      expect(() => compileTree(`
        @f = (n Integer) -> {
          t = ((x Integer) -> x + 1, (y Integer) -> y * 2)
          return t(n)
        }
      `)).toThrow(anyFirst);
    });

    it('replied', () => {
      expect(() => compileTree(`
        @f = (n Integer) -> {
          return ((x Integer) -> x + 1, (y Integer) -> y * 2)
        }
      `)).toThrow(anyFirst);
    });

    it('a whole body', () => {
      expect(() => compileTree(`
        @f = (n Integer) -> ((x Integer) -> x + 1, (y Integer) -> y * 2)
      `)).toThrow(anyFirst);
    });

    it('piped into', () => {
      expect(() => compileTree(`
        @f = (n Integer) -> n |> ((x Integer) -> x + 1, (y Integer) -> y * 2)
      `)).toThrow(anyFirst);
    });

    it('one per line', () => {
      expect(() => compileTree(`
        f = (
          (x Integer) -> x + 1
          (y Integer) -> y * 2
        )
      `)).toThrow(anyFirst);
    });
  });
});

// `Function()` and a typed `()` are the same empty overload, typed by the
// declaration; `<<` appends to it.
describe('the empty overload', () => {
  it('a name bound to () is an overload, which its name alone doesn\'t call', () => {
    expect(() => compileTree(`
      @g = (k Integer) -> {
        x = ()
        return x == ()
      }
    `)).toThrow("'x' is an overload, which takes no call by its name alone: call it 'x(…)', or use &x for the function itself");
  });

  it('() is a tuple: no name is typed by it', () => {
    expect(() => compileTree(`
      @g = (k Integer) -> {
        x () = ()
        return 1
      }
    `)).toThrow("a name isn't typed by a tuple shape");
  });

  it('() is a tuple: no cell is typed by it', () => {
    expect(() => compileTree(`
      c *() = ()
      @g = (k Integer) -> 1
    `)).toThrow("a name isn't typed by a tuple shape");
  });

  it('() is a tuple, never a List element', () => {
    expect(() => compileTree(`
      @g = (k Integer) -> {
        xs = [(), ()]
        return 1
      }
    `)).toThrow("a tuple written in a List is no value, and a List's element is one value");
  });

  it('a call of an empty overload no clause is added to never matches', () => {
    expect(() => compileTree(`
      h (Integer) -> (Text) = ()
      @g = (k Integer) -> {
        v Text = h(k)
        return v
      }
    `)).toThrow("'h' is the empty overload, and no clause is added to it, so a call of it never matches: add one, 'h << (…) -> …'");
  });

  it('a call of an empty overload bound in a body and never added to there', () => {
    expect(() => compileTree(`
      @g = (k Integer) -> {
        f = ()
        v Integer = f(k)
        return v
      }
    `)).toThrow("'f' is the empty overload, and no clause is added to it, so a call of it never matches: add one, 'f << (…) -> …'");
  });

  it('a [] is a List, which is not called', () => {
    expect(() => compileTree(`
      @g = (k Integer) -> {
        xs List[Integer] = []
        v Integer = xs(k)
        return v
      }
    `)).toThrow("'xs' is a List, which isn't called: an overload is written in parens, '(head -> value, …)'");
  });
});

// `[ … ]` is always a List: its entries are elements, and a List of functions is data.
describe('a List is never an overload — compile errors', () => {
  it('a List of functions is not called', () => {
    expect(() => compileTree(`
      f = (x Integer) -> "f"
      g = (x Integer) -> "g"
      fns = [&f, &g]
      @go = (k Integer) -> {
        v Text = fns(k)
        return v
      }
    `)).toThrow("'fns' is a List, which isn't called: an overload is written in parens, '(head -> value, …)'");
  });

  it('a List of functions bound in a body is not called', () => {
    expect(() => compileTree(`
      f = (x Integer) -> "f"
      g = (x Integer) -> "g"
      @go = (k Integer) -> {
        fns = [&f, &g]
        v Text = fns(k)
        return v
      }
    `)).toThrow("'fns' is a List, which isn't called: an overload is written in parens, '(head -> value, …)'");
  });

  it('a List written in place is not called', () => {
    expect(() => compileTree(`
      f = (x Integer) -> x
      @go = (k Integer) -> [&f](k)
    `)).toThrow("A List isn't called: an overload is written in parens, '(head -> value, …)'");
  });

  it('a function type is not given a List: the empty overload is ()', () => {
    expect(() => compileTree(`
      f (Integer) -> (Text) = []
      @go = (k Integer) -> 1
    `)).toThrow("function signature mismatch: expected (Integer) -> (Text), got a List, which isn't a function: the empty overload is '()'");
  });

  it('a clause in brackets is no List element', () => {
    expect(() => compileTree(`
      @go = (k Text) -> k |> [
        "a" -> 1
      ]
    `)).toThrow();
  });
});

// Only a function is called: a value of another type isn't.
describe('a value that isn\'t a function is not called — compile errors', () => {
  it('a file-level Integer', () => {
    expect(() => compileTree(`
      count = 3
      @a = (n Integer) -> count(n)
    `)).toThrow("'count' is an Integer, which isn't called");
  });

  it('a Text bound in a body', () => {
    expect(() => compileTree(`
      @e = (n Integer) -> {
        s Text = "x"
        return s(n)
      }
    `)).toThrow("'s' is a Text, which isn't called");
  });

  it('a file-level tuple', () => {
    expect(() => compileTree(`
      ...pair = (3, "a")
      @b = (n Integer) -> pair(n)
    `)).toThrow("'pair' is a tuple, which isn't called");
  });

  it('a file-level tuple holding a function', () => {
    expect(() => compileTree(`
      g = (x Integer) -> x
      ...mixed = (&g, 3)
      @c = (n Integer) -> mixed(n)
    `)).toThrow("'mixed' is a tuple, which isn't called");
  });

  it('a tuple bound in a body', () => {
    expect(() => compileTree(`
      @d = (n Integer) -> {
        ...t = (3, "a")
        return t(n)
      }
    `)).toThrow("'t' is a tuple, which isn't called");
  });

  it('a tuple holding a function, bound in a body', () => {
    expect(() => compileTree(`
      g = (x Integer) -> x
      @c = (n Integer) -> {
        ...mixed = (&g, 3)
        return mixed(n)
      }
    `)).toThrow("'mixed' is a tuple, which isn't called");
  });
});

describe('a value that isn\'t a function has no reference — compile errors', () => {
  it('an Integer param, bound', () => {
    expect(() => compileTree(`
      @r = (k Integer) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is an Integer, which isn't a function");
  });

  it('a Text param, replied', () => {
    expect(() => compileTree(`
      @r = (k Text) -> &k
    `)).toThrow("'&k': 'k' is a Text, which isn't a function");
  });

  it('an Integer param, passed to a function param', () => {
    expect(() => compileTree(`
      ap = (f (Integer) -> (Integer)) -> f(1)
      @r = (k Integer) -> ap(&k)
    `)).toThrow("'&k': 'k' is an Integer, which isn't a function");
  });

  it('a file-level Integer', () => {
    expect(() => compileTree(`
      count = 3
      ap = (f (Integer) -> (Integer)) -> f(1)
      @r = { return ap(&count) }
    `)).toThrow("'&count': 'count' is an Integer, which isn't a function");
  });

  it('a tuple', () => {
    expect(() => compileTree(`
      @r = {
        ...t = (1, 2)
        h = &t
        return 1
      }
    `)).toThrow("'&t': 't' is a tuple, which isn't a function");
  });

  it('a List', () => {
    expect(() => compileTree(`
      @r = {
        xs = [1]
        h = &xs
        return 1
      }
    `)).toThrow("'&xs': 'xs' is a List, which isn't a function");
  });

  it('a term', () => {
    expect(() => compileTree(`
      term P(n: Integer)
      @r = (p P) -> {
        h = &p
        return 1
      }
    `)).toThrow("'&p': 'p' is a 'P', which isn't a function");
  });

  it('a union none of whose members is a function', () => {
    expect(() => compileTree(`
      @r = (k Integer | Text) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is 'Integer | Text', which isn't a function");
  });

  it('a value that may be null, bound', () => {
    expect(() => compileTree(`
      @s = (k Integer | null) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is 'Integer | null', which isn't a function");
  });

  it('a value that may be null, replied', () => {
    expect(() => compileTree(`
      @r = (k Text | null) -> &k
    `)).toThrow("'&k': 'k' is 'Text | null', which isn't a function");
  });

  it("a term's own name", () => {
    expect(() => compileTree(`
      term P(n: Integer)
      @r = {
        h = &P
        return 1
      }
    `)).toThrow("'&P': 'P' is a term, which isn't a function");
  });
});

// A clause's body is checked with the name it binds, as written.
describe('overloads in parens — a clause body is checked', () => {
  it('a bind of a bound head', () => {
    expect(() => compileTree(`
      @g = (key Integer) -> {
        r Integer = key |> (
          0 -> 1
          x -> {
            t Text = x
            2
          }
        )
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });
});

// A name declared with a function type keeps it: what's bound to it, and each clause
// `<<` appends after an empty `()` or `Function()`, takes what the type takes and
// gives what it gives.
describe('a function type is kept by its clauses — compile errors', () => {
  it('a clause appended to a typed ()', () => {
    expect(() => compileTree(`
      shape (Integer) -> (Text) = ()
      shape << (n Integer) -> 1
      @go = () -> 1
    `)).toThrow("'shape' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });

  it('a clause appended to Function()', () => {
    expect(() => compileTree(`
      shape (Integer) -> (t: Text) = Function()
      shape << (n Integer) -> "n"
      @go = () -> 1
    `)).toThrow("'shape' is declared (Integer) -> (t: Text), and this function is (Integer) -> (Text)");
  });

  it('a clause appended in a body', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> {
        f (Integer) -> (Text) = ()
        f << (n Text) -> "l"
        return 1
      }
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Text) -> (Text)");
  });

  it('a clause added to a function bound to the type', () => {
    expect(() => compileTree(`
      @go = {
        f () -> (Integer) = () -> 1
        f << (x Text) -> 2
        return f()
      }
    `)).toThrow("'f' is declared () -> (Integer), and this function is (Text) -> (Integer) (line 4)");
  });

  it('a clause added to a function with a default, bound to the type', () => {
    expect(() => compileTree(`
      @go = {
        f () -> (Integer) = (x Integer = 1) -> x
        f << (x Text) -> 2
        return f()
      }
    `)).toThrow("'f' is declared () -> (Integer), and this function is (Text) -> (Integer) (line 4)");
  });

  it('a function bound to the type', () => {
    expect(() => compileTree(`
      @go = (k Integer) -> {
        f (Integer) -> (Text) = (n Integer) -> 1
        return 1
      }
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });
});
