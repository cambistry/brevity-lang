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
});

describe('a value that isn\'t a function has no reference — compile errors', () => {
  it('a function that may be null is one', () => {
    expect(() => compileSource(`
      @r = (k ((Integer) -> (Integer)) | null) -> &k
    `)).not.toThrow();
  });
});

