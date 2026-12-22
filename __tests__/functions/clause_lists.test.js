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
    Namer = () -> *{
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
      { input: { id: '1', op: { key: ['esc', 0] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { key: ['r', 4] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { key: ['x', 6] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { key: ['x', 1] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('one head per argument; a name binds it; the first match answers', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pair: [0, 7] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { pair: [3, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 300, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { pair: [3, 4] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed head binds a value of that type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sign: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'zero', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { sign: -2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'minus', ty: 'Text', to: 'c' } },
    );
  });

  it('a write in a clause belongs to the function that defines it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'bump!': 'up' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'bump!': 'down' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('on one line, comma-separated; a group of one function is that function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { one: [0, 7] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { one: [3, 7] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { lone: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 13, ty: 'Integer', to: 'c' } },
    );
  });

  it('one function in parens, piped into or called where it stands, is called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { piped: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { pipedBound: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 14, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { pipedGuarded: 9 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { pipedGuarded: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { pipedEmpty: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { calledWhole: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 13, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { calledBound: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 23, ty: 'Integer', to: 'c' } },
    );
  });

  it('bound in a body, a handler\'s or a class function\'s, on one line or one per line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { bodyGroup: [0, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['z', 1, 'Z'], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
      { input: { id: '2', op: { bodyGroup: [3, 'b'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: ['n', 2, 'O'], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
      { input: { id: '3', op: { classGroup: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { classGroup: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 'o', ty: 'Text', to: 'c' } },
    );
  });

  it('in brackets, a lambda and a bare value are each a List element', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { listed: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a group with a value among its entries is a tuple, led by a lambda or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tupleLed: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['#<:tupleLed:@0>', 2], ty: [['%f', { re: ['Integer'], writes: false }], 'Integer'], to: 'c' } },
      { input: { id: '2', op: { tupleWhole: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['#<:tupleWhole:@0>', 2], ty: [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], 'Integer'], to: 'c' } },
    );
  });

  it('a group of clauses only, on one line, is an overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lineGroup: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { lineGroup: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'n', ty: 'Text', to: 'c' } },
    );
  });

  it('each paren form keeps its reading: grouping, a tuple, lambda params, a lambda in parens', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { readings: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 38, ty: 'Integer', to: 'c' } },
    );
  });

  it('no match: a public overload is unhandled; inside a function, the call fails', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { answer: 'yes' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { answer: 'maybe' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', ex: { answer: 'unhandled' }, to: 'c' } },
      { input: { id: '3', op: { strict: 'b' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', ex: { strict: 'error' }, to: 'c' } },
    );
  });
});

// Each clause is a function of its own profile, so one overload's clauses differ in arity and
// type (notes/overloads-are-tuples-2026-12-15.md, "Entries"): `else` takes any args, of any
// arity, or none; a value is no clause, so `() -> v` answers a call of none. A function's own overload (`g << …` in
// its body) dispatches as a file's does.
describe('an overload\'s clauses differ in profile', () => {
  const script = `
    f = (
      0 -> "zero"
      (n Integer) -> "n"
      (s Text) -> "text"
      (a Integer, b Integer) -> "two"
      () -> "none"
      else -> "other"
    )
    tail = (a Integer, ...r) -> {
      x, y = r
      return a, x, y
    }
    total *Integer = 0
    C = (k Integer) -> *{
      @pick = (v Integer) -> {
        g = (
          (x Integer) -> x + k
          else -> -1
        )
        return g(v), g()
      }
    }
    @file = (n Integer, s Text) -> {
      return f(0), f(n), f(s), f(n, n), f(), f(s, s, s)
    }
    @local = (n Integer, s Text) -> {
      g = (
        (x Integer) -> x + n
        (t Text) -> 0
        else -> -1
      )
      return g(n), g(s), g(), g(s, n)
    }
    @appended = (n Integer, s Text) -> {
      h = (x Integer) -> "i"
      h << (t Text) -> "t"
      h << (a Integer, b Integer) -> "two"
      return h(n), h(s), h(n, n)
    }
    @piped = (v Integer, t Text) -> {
      a = v |> (0 -> "zero", (n Integer) -> "n", (s Text) -> "text", else -> "other")
      b = t |> (0 -> "zero", (n Integer) -> "n", (s Text) -> "text", else -> "other")
      c = () |> (else -> "none")
      return a, b, c
    }
    @inLambda = (n Integer) -> {
      xs List[Integer] = [0, n]
      return List.map(xs) (x) -> x |> (0 -> "z", else -> "o")
    }
    @asValue = (n Integer) -> {
      h = &f
      return h(n), h()
    }
    @rest = (n Integer, s Text) -> {
      p, q, z = tail(n, s, n)
      return p, q, z
    }
    @nested = (n Integer) -> n |> (0 -> "z", (m Integer) -> m |> (1 -> "one", else -> "many"))
    count = (1 -> "one", else -> "many")
    @nestedCall = (n Integer) -> n |> (0 -> "z", (m Integer) -> count(m))
    @captureBound = (n Integer) -> {
      g = ((x Integer) -> x + n, else -> -1)
      h = &g
      return h(1)
    }
    applyTwo = (f (Integer) -> (Integer)) -> { return f(2) }
    @capturePassed = (n Integer) -> {
      g = ((x Integer) -> x * n, else -> -1)
      return applyTwo(&g)
    }
    @captureCalled = (n Integer) -> {
      g = ((x Integer) -> x + n, else -> -1)
      return g(5)
    }
    @inClass = (n Integer) -> {
      p, q = C(10).pick(n)
      return p, q
    }
    @bump! = (v Integer) -> {
      r = v |> (
        0 -> "zero"
        (x Integer) -> {
          total <- total + x
          return "bumped"
        }
      )
      return r, total
    }
  `;

  it('a call takes the first clause of its arity and types; else takes any other, `() -> v` none', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { file: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['zero', 'n', 'text', 'two', 'none', 'other'], ty: ['Text', 'Text', 'Text', 'Text', 'Text', 'Text'], to: 'c' } },
    );
  });

  it('bound in a body, reading its locals; added to with <<', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { local: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [10, 0, -1, -1], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { appended: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: ['i', 't', 'two'], ty: ['Text', 'Text', 'Text'], to: 'c' } },
    );
  });

  it('piped into, by each type; () piped into else; in a lambda; as a value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { piped: [0, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['zero', 'text', 'none'], ty: ['Text', 'Text', 'Text'], to: 'c' } },
      { input: { id: '2', op: { piped: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: ['n', 'text', 'none'], ty: ['Text', 'Text', 'Text'], to: 'c' } },
      { input: { id: '3', op: { inLambda: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['z', 'o'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '4', op: { asValue: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: ['n', 'none'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });

  it('a rest param takes the args past the params before it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { rest: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'a', 5], ty: ['Integer', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it("reading its function's names, as a value: bound and called through it, passed to a function, and called", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { captureBound: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { capturePassed: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 20, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { captureCalled: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 15, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a clause\'s body, another, piped into or called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { nested: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'many', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { nested: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { nested: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { nestedCall: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 'many', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: { nestedCall: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('in a class\'s function, reading its fields; a clause that writes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inClass: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [15, -1], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { 'bump!': 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['zero', 0], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { 'bump!': 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['bumped', 5], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });
});

describe('overloads in parens — compile errors', () => {
  it('a function calling one whose clause writes writes too', () => {
    expect(() => compileSource(`
      total *Integer = 0
      @bump = (v Integer) -> v |> (0 -> 0, (x Integer) -> {
        total <- total + x
        return x
      })
    `)).toThrow("'@bump' writes (a clause of an overload in parens), so it must be named '@bump!' or '@bump.'");
  });

  it('else comes last', () => {
    expect(() => compileSource(`
      @g = (k Text) -> k |> (
        else -> 1
        "a" -> 2
      )
    `)).toThrow("In an overload, 'else' is the last clause: it takes any args, so the ones after it can never match");
  });

  it('a clause after one whose union takes its type can never match', () => {
    expect(() => compileSource(`
      f = (
        (x Integer | Text) -> "either"
        (x Integer) -> "int"
      )
    `)).toThrow('In an overload, clause 2 can never match: clause 1 before it takes every call it does');
  });

  it('an overload holds only functions: a value beside a pattern is an error', () => {
    expect(() => compileSource(`
      f = (
        0 -> "zero"
        "none"
      )
    `)).toThrow("Every entry of an overload is a clause: 'head -> value'");
  });

  it('a clause no earlier one leaves a call to can never match', () => {
    expect(() => compileSource(`
      f = (
        x -> 1
        0 -> 2
      )
    `)).toThrow('In an overload, clause 2 can never match: clause 1 before it takes every call it does');
  });

  // A group of lambdas alone is an overload wherever it stands, never a tuple of them.
  describe('a group of lambdas is an overload wherever it stands: a clause the one before takes is never reached', () => {
    const anyFirst = 'In an overload, clause 2 can never match: clause 1 before it takes every call it does';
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

  it('a name no other head types is a param of no type', () => {
    expect(() => compileSource(`
      one = ((0, y) -> y, else -> 0)
      @g = (a Integer, b Integer) -> one(a, b)
    `)).toThrow("Param 'y' of 'one' needs a type: a function's params are written. Write it: 'y T', or 'y Anything'");
  });

  it('an argument a condition alone stands for, with no head to type it, is named by its place', () => {
    expect(() => compileSource(`
      f = (
        (t > 5) -> 1
        x, y -> 2
      )
    `)).toThrow("Argument 1 of the overload 'f' needs a type, and no head for it has one: write it on a head, '(x T) -> …'");
  });

  it('an overload in parens a call doesn\'t fit is named by its form', () => {
    expect(() => compileSource(`
      @g = (a Integer) -> a |> ((0, y Integer) -> y, (1, y Integer) -> 1)
    `)).toThrow('An overload in parens doesn\'t match any function signature: (Integer, Integer). Got 1 positional.');
  });

  it('an argument of an overload in parens given another type is named by its place', () => {
    expect(() => compileSource(`
      @g = (a Text) -> a |> (0 -> 1, 1 -> 2)
    `)).toThrow("the overload passes its argument 1 a Text, which isn't an Integer");
  });

  it('with a condition head, the clauses take one number of arguments', () => {
    expect(() => compileSource(`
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
      { input: { id: '1', op: { shape: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'n', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { other: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'o', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { local: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'l', ty: 'Text', to: 'c' } },
    );
  });

  it('() is a value: an untyped bind, and alone in a call\'s parens, its args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { some: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 's', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'piped', fr: 'c' } },
      { output: { id: '2', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'pipedRef', fr: 'c' } },
      { output: { id: '3', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'called', fr: 'c' } },
      { output: { id: '4', re: 'winning', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: { nothing: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', ex: { nothing: 'unhandled' }, to: 'c' } },
      { input: { id: '6', op: 'tuple', fr: 'c' } },
      { output: { id: '6', re: { result: [] }, ty: { result: [] }, to: 'c' } },
      { input: { id: '7', op: { either: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: [], ty: [], to: 'c' } },
      { input: { id: '8', op: { eitherPair: 0 }, ty: 'Integer', fr: 'c' } },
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
    `)).toThrow("a tuple written in a List is no value, and a List's element is one value");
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

// Only a function is called: a value of another type isn't.
describe('a value that isn\'t a function is not called — compile errors', () => {
  it('a file-level Integer', () => {
    expect(() => compileSource(`
      count = 3
      @a = (n Integer) -> count(n)
    `)).toThrow("'count' is an Integer, which isn't called");
  });

  it('a Text bound in a body', () => {
    expect(() => compileSource(`
      @e = (n Integer) -> {
        s Text = "x"
        return s(n)
      }
    `)).toThrow("'s' is a Text, which isn't called");
  });

  it('a file-level tuple', () => {
    expect(() => compileSource(`
      pair = (3, "a")
      @b = (n Integer) -> pair(n)
    `)).toThrow("'pair' is a tuple, which isn't called");
  });

  it('a file-level tuple holding a function', () => {
    expect(() => compileSource(`
      g = (x Integer) -> x
      mixed = (&g, 3)
      @c = (n Integer) -> mixed(n)
    `)).toThrow("'mixed' is a tuple, which isn't called");
  });

  it('a tuple bound in a body', () => {
    expect(() => compileSource(`
      @d = (n Integer) -> {
        t = (3, "a")
        return t(n)
      }
    `)).toThrow("'t' is a tuple, which isn't called");
  });

  it('a tuple holding a function, bound in a body', () => {
    expect(() => compileSource(`
      g = (x Integer) -> x
      @c = (n Integer) -> {
        mixed = (&g, 3)
        return mixed(n)
      }
    `)).toThrow("'mixed' is a tuple, which isn't called");
  });
});

describe('a value that isn\'t a function has no reference — compile errors', () => {
  it('an Integer param, bound', () => {
    expect(() => compileSource(`
      @r = (k Integer) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is an Integer, which isn't a function");
  });

  it('a Text param, replied', () => {
    expect(() => compileSource(`
      @r = (k Text) -> &k
    `)).toThrow("'&k': 'k' is a Text, which isn't a function");
  });

  it('an Integer param, passed to a function param', () => {
    expect(() => compileSource(`
      ap = (f (Integer) -> (Integer)) -> f(1)
      @r = (k Integer) -> ap(&k)
    `)).toThrow("'&k': 'k' is an Integer, which isn't a function");
  });

  it('a file-level Integer', () => {
    expect(() => compileSource(`
      count = 3
      ap = (f (Integer) -> (Integer)) -> f(1)
      @r = { return ap(&count) }
    `)).toThrow("'&count': 'count' is an Integer, which isn't a function");
  });

  it('a tuple', () => {
    expect(() => compileSource(`
      @r = {
        t = (1, 2)
        h = &t
        return 1
      }
    `)).toThrow("'&t': 't' is a tuple, which isn't a function");
  });

  it('a List', () => {
    expect(() => compileSource(`
      @r = {
        xs = [1]
        h = &xs
        return 1
      }
    `)).toThrow("'&xs': 'xs' is a List, which isn't a function");
  });

  it('a term', () => {
    expect(() => compileSource(`
      term P(n: Integer)
      @r = (p P) -> {
        h = &p
        return 1
      }
    `)).toThrow("'&p': 'p' is a 'P', which isn't a function");
  });

  it('a union none of whose members is a function', () => {
    expect(() => compileSource(`
      @r = (k Integer | Text) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is 'Integer | Text', which isn't a function");
  });

  it('a value that may be null, bound', () => {
    expect(() => compileSource(`
      @s = (k Integer | null) -> {
        h = &k
        return 1
      }
    `)).toThrow("'&k': 'k' is 'Integer | null', which isn't a function");
  });

  it('a value that may be null, replied', () => {
    expect(() => compileSource(`
      @r = (k Text | null) -> &k
    `)).toThrow("'&k': 'k' is 'Text | null', which isn't a function");
  });

  it('a function that may be null is one', () => {
    expect(() => compileSource(`
      @r = (k ((Integer) -> (Integer)) | null) -> &k
    `)).not.toThrow();
  });

  it("a term's own name", () => {
    expect(() => compileSource(`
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
