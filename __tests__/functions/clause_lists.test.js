import { expectBehavior, compileSource } from '../helpers.js';

// A paren group of clauses, `head -> value`, is an overload: tried in order, the
// first clause whose heads match answers; no match is unhandled
// (notes/overloads-are-tuples-2026-12-15.md, notes/clause-lists-2026-11-25.md).
describe('overloads in parens', () => {
  const script = `
    n *Integer = 0
    pair = (
      0, y -> y
      x, 0 -> x * 100
      x, y -> x + y
    )
    sign = (
      0 -> "zero"
      (n Integer) -> if (n > 0) "plus" else "minus"
    )

    @key = (k Text, t Integer) -> {
      v Integer = k |> (
        "enter" | "esc" -> 1
        "r" -> {
          w Integer = t * 2
          w + 1
        }
        (t > 5) -> 3
        else -> 4
      )
      return v
    }
    @pair = (a Integer, b Integer) -> {
      v Integer = pair(a, b)
      return v
    }
    @sign = (k Integer) -> {
      v Text = sign(k)
      return v
    }
    @strict = (k Text) -> {
      v Integer = k |> (
        "a" -> 1
      )
      return v
    }
    @bump! = (k Text) -> {
      v Integer = k |> (
        "up" -> {
          n <- n + 1
          n
        }
        else -> n
      )
      return v
    }
    @answer = (
      "yes" -> 1
      "no" -> 0
    )
    one = ((0, y Integer) -> y, else -> 0)
    lone = (
      (x Integer) -> x * 2
    )
    wrapped = ((x Integer) -> x + 1)
    @one = (a Integer, b Integer) -> one(a, b)
    @lone = (a Integer) -> lone(a) + wrapped(a)
    @tupleLed = (n Integer) -> {
      return (() -> 1, 2)
    }
    @tupleWhole = (n Integer) -> ((x Integer) -> x + 1, 2)
    @lineGroup = (n Integer) -> n |> ((0) -> "z", (m Integer) -> "n")
    @piped = (n Integer) -> n |> ((x Integer) -> x + 1)
    @pipedBound = (n Integer) -> {
      v Integer = n |> ((x Integer) -> x * 3 + n)
      w Integer = n |> (
        (x Integer) -> x - 1
      )
      return v + w
    }
    @pipedGuarded = (n Integer) -> n |> ((x Integer) -> {
      if (x > 5) { return 1 }
      return x * 2
    })
    @pipedEmpty = (n Integer) -> {
      return () |> (() -> n)
    }
    @calledWhole = (n Integer) -> ((x Integer) -> x + 10)(n)
    @calledBound = (n Integer) -> {
      v Integer = ((x Integer) -> x + n)(20)
      return v
    }
    Namer = *() -> {
      @name = (k Integer) -> {
        g = (0 -> "z", else -> "o")
        return g(k)
      }
    }
    @bodyGroup = (n Integer, k Text) -> {
      f = (0 -> "z", (m Integer) -> "n")
      g = ("a" -> 1, else -> 2)
      h = (
        0 -> "Z"
        else -> "O"
      )
      return f(n), g(k), h(n)
    }
    @classGroup = (n Integer) -> Namer().name(n)
    @listed = (n Integer) -> {
      xs = [(x Integer) -> x * 2, n]
      return List.size(xs)
    }
    @readings = (n Integer) -> {
      g Integer = (n + 1) * 2
      a, b = (n, 3)
      f = (x Integer) -> x * 10
      h = ((x Integer) -> x + 5)
      return g + a + b + f(n) + h(n)
    }
  `;

  it('literal and union heads, a block body, a condition, else', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['esc', 0], 'key'], ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [['r', 4], 'key'], ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: [['x', 6], 'key'], ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: [['x', 1], 'key'], ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('one head per argument; a name binds it; the first match answers', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0, 7], 'pair'], ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[3, 0], 'pair'], ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 300, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: [[3, 4], 'pair'], ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed head binds a value of that type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'sign'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'zero', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[-2], 'sign'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'minus', ty: 'Text', to: 'c' } },
    );
  });

  it('a write in a clause belongs to the function that defines it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['up'], 'bump!'], ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [['down'], 'bump!'], ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('on one line, comma-separated; a group of one function is that function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0, 7], 'one'], ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[3, 7], 'one'], ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: [[4], 'lone'], ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 13, ty: 'Integer', to: 'c' } },
    );
  });

  it('one function in parens, piped into or called where it stands, is called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'piped'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[3], 'pipedBound'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 14, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: [[9], 'pipedGuarded'], ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: [[2], 'pipedGuarded'], ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: [[3], 'pipedEmpty'], ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: [[3], 'calledWhole'], ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 13, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: [[3], 'calledBound'], ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 23, ty: 'Integer', to: 'c' } },
    );
  });

  it('bound in a body, a handler\'s or a class function\'s, on one line or one per line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0, 'a'], 'bodyGroup'], ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['z', 1, 'Z'], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
      { input: { id: '2', op: [[3, 'b'], 'bodyGroup'], ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: ['n', 2, 'O'], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
      { input: { id: '3', op: [[0], 'classGroup'], ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: [[5], 'classGroup'], ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 'o', ty: 'Text', to: 'c' } },
    );
  });

  it('in brackets, a lambda and a bare value are each a List element', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'listed'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a group with a value among its entries is a tuple, led by a lambda or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'tupleLed'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['#<:tupleLed:@0>', 2], ty: [['%f', { re: ['Integer'], writes: false }], 'Integer'], to: 'c' } },
      { input: { id: '2', op: [[0], 'tupleWhole'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['#<:tupleWhole:@0>', 2], ty: [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], 'Integer'], to: 'c' } },
    );
  });

  it('a group of clauses only, on one line, is an overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'lineGroup'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[3], 'lineGroup'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'n', ty: 'Text', to: 'c' } },
    );
  });

  it('each paren form keeps its reading: grouping, a tuple, lambda params, a lambda in parens', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'readings'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 38, ty: 'Integer', to: 'c' } },
    );
  });

  it('no match: a public overload is unhandled; inside a function, the call fails', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['yes'], 'answer'], ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [['maybe'], 'answer'], ty: 'Text', fr: 'c' } },
      { output: { id: '2', ex: { answer: 'unhandled' }, to: 'c' } },
      { input: { id: '3', op: [['b'], 'strict'], ty: 'Text', fr: 'c' } },
      { output: { id: '3', ex: { strict: 'error' }, to: 'c' } },
    );
  });
});

describe('overloads in parens — compile errors', () => {
  it('else comes last', () => {
    expect(() => compileSource(`
      @g = (k Text) -> k |> (
        else -> 1
        "a" -> 2
      )
    `)).toThrow("In an overload, a clause that takes any value ('else', or names alone, typed or not) is the last: the ones after it can never match");
  });

  it('a clause of names alone is the last', () => {
    expect(() => compileSource(`
      f = (
        x -> 1
        0 -> 2
      )
    `)).toThrow("In an overload, a clause that takes any value ('else', or names alone, typed or not) is the last: the ones after it can never match");
  });

  // A group of lambdas alone is an overload wherever it stands, never a tuple of them.
  describe('a group of lambdas is an overload wherever it stands: the first takes every value', () => {
    const anyFirst = "In an overload, a clause that takes any value ('else', or names alone, typed or not) is the last: the ones after it can never match";
    it('bound at file level', () => {
      expect(() => compileSource(`
        both = ((x Integer) -> x + 1, (y Integer) -> y * 2)
        @f = (n Integer) -> both(n)
      `)).toThrow(anyFirst);
    });
    it('bound in a body', () => {
      expect(() => compileSource(`
        @f = (n Integer) -> {
          t = ((x Integer) -> x + 1, (y Integer) -> y * 2)
          return t(n)
        }
      `)).toThrow(anyFirst);
    });
    it('replied', () => {
      expect(() => compileSource(`
        @f = (n Integer) -> {
          return ((x Integer) -> x + 1, (y Integer) -> y * 2)
        }
      `)).toThrow(anyFirst);
    });
    it('a whole body', () => {
      expect(() => compileSource(`
        @f = (n Integer) -> ((x Integer) -> x + 1, (y Integer) -> y * 2)
      `)).toThrow(anyFirst);
    });
    it('piped into', () => {
      expect(() => compileSource(`
        @f = (n Integer) -> n |> ((x Integer) -> x + 1, (y Integer) -> y * 2)
      `)).toThrow(anyFirst);
    });
    it('one per line', () => {
      expect(() => compileSource(`
        f = (
          (x Integer) -> x + 1
          (y Integer) -> y * 2
        )
      `)).toThrow(anyFirst);
    });
  });

  it('an argument no head types is named by its place', () => {
    expect(() => compileSource(`
      one = ((0, y) -> y, else -> 0)
      @g = (a Integer, b Integer) -> one(a, b)
    `)).toThrow("Argument 2 of the overload 'one' needs a type, and no head for it has one: write it on a head, '(x T) -> …'");
  });

  it('an overload in parens a call doesn\'t fit is named by its form', () => {
    expect(() => compileSource(`
      @g = (a Integer, b Integer) -> (a, b) |> ((0, y Integer) -> y, else -> 0)
    `)).toThrow('An overload in parens doesn\'t match any function signature: (Integer, Integer). Got 1 positional.');
  });

  it('an argument of an overload in parens given another type is named by its place', () => {
    expect(() => compileSource(`
      @g = (a Text) -> a |> (0 -> 1, else -> 2)
    `)).toThrow("the overload passes its argument 1 a Text, which isn't an Integer");
  });

  it('the heads for one argument share a type', () => {
    expect(() => compileSource(`
      f = (
        0 -> 1
        "a" -> 2
      )
    `)).toThrow("In an overload, the heads for one argument share a type: here 'Integer' and 'Text'");
  });

  it('every entry is a clause', () => {
    expect(() => compileSource(`
      @g = (k Text) -> k |> (
        "a" -> 1
        2
      )
    `)).toThrow("Every entry of an overload is a clause: 'head -> value'");
  });

  it('the clauses take the same number of arguments', () => {
    expect(() => compileSource(`
      f = (
        0 -> 1
        x, y -> 2
      )
    `)).toThrow('The clauses of an overload take the same number of arguments: here 1 and 2');
  });

  it('a Boolean is matched with if/else', () => {
    expect(() => compileSource(`
      @g = (b Boolean) -> b |> (
        true -> 1
        else -> 0
      )
    `)).toThrow('A Boolean is matched with if/else');
  });
});

// `Function()` and a typed `()` are the same empty overload, typed by the
// declaration; `<<` appends to it.
describe('the empty overload', () => {
  const script = `
    fn = () -> "winning"
    some = ()
    some << (n Integer) -> "s"
    @piped = { return () |> fn }
    @pipedRef = { return () |> &fn }
    @called = { return fn(()) }
    @nothing = ()
    @tuple = { return result: () }
    @either = (n Integer) -> {
      return if (n > 0) () else ()
    }
    @eitherPair = (n Integer) -> {
      return if (n > 0) (1, k: "a") else (2, k: "b")
    }
    @some = (k Integer) -> {
      v Text = some(k)
      return v
    }
    shape (Integer) -> (Text) = ()
    shape << (n Integer) -> "n"
    other (Integer) -> (Text) = Function()
    other << (n Integer) -> "o"
    @shape = (k Integer) -> {
      v Text = shape(k)
      return v
    }
    @other = (k Integer) -> {
      v Text = other(k)
      return v
    }
    @local = (k Integer) -> {
      f (Integer) -> (Text) = ()
      f << (n Integer) -> "l"
      v Text = f(k)
      return v
    }
  `;

  it('a typed () in a class and in a body, and Function()', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'shape'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'n', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[1], 'other'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'o', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: [[1], 'local'], ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'l', ty: 'Text', to: 'c' } },
    );
  });

  it('() is a value: an untyped bind, and alone in a call\'s parens, its args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'some'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 's', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'piped', fr: 'c' } },
      { output: { id: '2', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'pipedRef', fr: 'c' } },
      { output: { id: '3', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'called', fr: 'c' } },
      { output: { id: '4', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: [[1], 'nothing'], ty: 'Integer', fr: 'c' } },
      { output: { id: '5', ex: { nothing: 'unhandled' }, to: 'c' } },
      { input: { id: '6', op: 'tuple', fr: 'c' } },
      { output: { id: '6', re: { result: [] }, ty: { result: [] }, to: 'c' } },
      { input: { id: '7', op: [[1], 'either'], ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: [], ty: [], to: 'c' } },
      { input: { id: '8', op: [[0], 'eitherPair'], ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: [2, { k: 'b' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it('a name bound to () is an overload, which its name alone doesn\'t call', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        x = ()
        return x == ()
      }
    `)).toThrow("'x' is an overload, which takes no call by its name alone: call it 'x(…)', or use &x for the function itself");
  });

  it('() is a tuple: no name is typed by it', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        x () = ()
        return 1
      }
    `)).toThrow("a name isn't typed by a tuple shape");
  });

  it('() is a tuple: no cell is typed by it', () => {
    expect(() => compileSource(`
      c *() = ()
      @g = (k Integer) -> 1
    `)).toThrow("a name isn't typed by a tuple shape");
  });

  it('() is a tuple, never a List element', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        xs = [(), ()]
        return 1
      }
    `)).toThrow("a List's elements are values, never a tuple");
  });

  it('a call of an empty overload no clause is added to never matches', () => {
    expect(() => compileSource(`
      h (Integer) -> (Text) = ()
      @g = (k Integer) -> {
        v Text = h(k)
        return v
      }
    `)).toThrow("'h' is the empty overload, and no clause is added to it, so a call of it never matches: add one, 'h << (…) -> …'");
  });

  it('a call of an empty overload bound in a body and never added to there', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        f = ()
        v Integer = f(k)
        return v
      }
    `)).toThrow("'f' is the empty overload, and no clause is added to it, so a call of it never matches: add one, 'f << (…) -> …'");
  });

  it('an untyped [] is a List, which is not called', () => {
    expect(() => compileSource(`
      @g = (k Integer) -> {
        xs = []
        v Integer = xs(k)
        return v
      }
    `)).toThrow("'xs' is a List, which isn't called: an overload is written in parens, '(head -> value, …)'");
  });
});

// `[ … ]` is always a List: its entries are elements, and a List of functions is data.
describe('a List is never an overload — compile errors', () => {
  it('a List of functions is not called', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      f = (x Integer) -> x
      @go = (k Integer) -> [&f](k)
    `)).toThrow("A List isn't called: an overload is written in parens, '(head -> value, …)'");
  });

  it('a function type is not given a List: the empty overload is ()', () => {
    expect(() => compileSource(`
      f (Integer) -> (Text) = []
      @go = (k Integer) -> 1
    `)).toThrow("function signature mismatch: expected (Integer) -> (Text), got a List, which isn't a function: the empty overload is '()'");
  });

  it('a clause in brackets is no List element', () => {
    expect(() => compileSource(`
      @go = (k Text) -> k |> [
        "a" -> 1
      ]
    `)).toThrow();
  });
});

// A clause's body is checked with the name it binds, as written.
describe('overloads in parens — a clause body is checked', () => {
  it('a bind of a bound head', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      shape (Integer) -> (Text) = ()
      shape << (n Integer) -> 1
      @go = () -> 1
    `)).toThrow("'shape' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });

  it('a clause appended to Function()', () => {
    expect(() => compileSource(`
      shape (Integer) -> (t: Text) = Function()
      shape << (n Integer) -> "n"
      @go = () -> 1
    `)).toThrow("'shape' is declared (Integer) -> (t: Text), and this function is (Integer) -> (Text)");
  });

  it('a clause appended in a body', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        f (Integer) -> (Text) = ()
        f << (n Text) -> "l"
        return 1
      }
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Text) -> (Text)");
  });

  it('a function bound to the type', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        f (Integer) -> (Text) = (n Integer) -> 1
        return 1
      }
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });
});
