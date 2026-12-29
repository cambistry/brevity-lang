# Several values take the spread; the pipe spreads a tuple (2026-12-28)

The user, 2026-12-28, from the review of `the-lowered-tree-carries-each-slot-s-wire-tag` (its
`whole` tag kind: a held tuple standing as the whole reply, `return t`, was the one place a field
typed by a tuple reached the tags). "The fact that we are making an exception for a return tuple
is the smell."

Supersedes, in `tuple-is-no-type-2026-12-23.md`: "A tuple spreads into args by standing there",
"`f(...t)` is not valid syntax, nor is a lone `...t` that structures nothing", "A tuple standing as
a positional arg spreads into the call's args" and "A lone tuple spreads by standing (`f(t)`) by the
collapse rule". In `a-tuple-is-destructured-only-2026-12-24.md`: "A tuple spreads into a call's
args by standing there". In `tuples-don-t-nest-2026-12-24.md`'s "What stays": `f(t)` as a call's
whole args. In `list-spread-and-gather-2026-12-23.md`: "A lone tuple spreads by standing (`f(t)`)".
In `every-name-is-typed-2026-12-08.md`: a value that is a call, standing as the reply, "passes the
call's tuple on whole", and "A reply of one call is that call's reply" for a call of several values.
In `pipe-and-clause-lists-settled-2026-11-26.md`: `v |> f(a)` is `f(v, a)` where `v` is several
values (it stands for one value, a term included).

## Decision

- **Several values are placed by `...`, in a reply and in a call's args alike.** A tuple held, or a
  call replying several values, is spread where its values go; standing alone it is an error, never
  an implicit forward:

  ```brevity
  two = () -> { return 1, k: "a" }
  accepts_two = (a Integer, k: Text) -> a

  @go = {
    ...t = two()
    return ...t                    \ the reply is t's values
  }
  @direct = { return ...two() }
  @call = { return accepts_two(...two()) }

  return t                         \ refused: t holds several values
  return two()                     \ refused: two() replies several
  accepts_two(two())               \ refused
  accepts_two(t)                   \ refused
  ```

- **An error, not a warning** (the user's lean, taken).
- **The pipe auto-spreads a pure tuple, never a value or a term** (the user, 2026-12-28). A left
  side of several values is spread as the leading args: `v |> f(a)` is `f(...v, a)`, positional ones
  before the call's own, named ones merged, the call's own winning. A left side of one value, a
  term included, is placed as itself: `v |> f(a)` is `f(v, a)`. **A term is never spread by the
  pipe:** `...p` takes a term apart into its fields, but the pipe applies no `...` of its own, so a
  term piped arrives whole:

  ```brevity
  two() |> accepts_two             \ accepts_two(...two())
  two() |> g(z: 3)                 \ g(...two(), z: 3)
  two() |> h(k: "b")               \ h(...two(), k: "b"): k overridden
  5 |> inc                         \ inc(5)
  Point(x: 1, y: 2) |> describe    \ describe(Point(x: 1, y: 2)), never describe(x: 1, y: 2)
  ```

  A difference from Elixir, where a function replies one value: a Brevity function replies a tuple,
  so its pipe places a tuple.
- **One value needs no spread:** `return one()`, `f(x())` for a call of one value, as today.
- **`...v` is `v`'s values, by `v`'s type:** a tuple's slots; a term's fields (in a bind or a
  destructure: spread-reads-a-type-s-fields-2026-12-05.md,
  a-type-value-destructures-only-by-spread-2026-12-05.md); any other value, itself. `v` is `...v`
  for a plain value (the user, 2026-12-28): there is no one-slot tuple (`(5)` is `5`, `...one = 5`
  binds an Integer), so a plain value and a "one-slot tuple" are one thing, and a spread of one is
  never an error. Otherwise a spread would break when a call's reply went from several values to
  one:

  ```brevity
  ...t = x()
  return ...t                      \ x()'s values, however many
  ```

  The term is the one case where `...` isn't identity, which is why the pipe spreads no term.

## Why

- A reply and a call's args are the same kind of tuple. Writing the spread wherever several values
  go makes the place a tuple's values land visible, and leaves no field holding a tuple: a held
  tuple standing as the reply was the one such field (the `whole` kind), and goes.
- The pipe is the operator whose meaning is to place its left side as the leading args, so a
  tuple's spread is in its definition rather than at each use, and multi-value piping keeps its
  look. It spreads only what is several values, so a term piped stays whole.

## Where the spread goes (the user, 2026-12-28)

**The rule: `...` goes where a tuple's values are placed into another,** a reply, a call's args, a
List literal; nowhere else. Every open item follows from it.

1. **A tail value and a lambda's body take it, as `return` does.** A body's last expression is its
   reply, and a one-expression lambda's value is: `{ ...two() }`, `() -> ...two()`; `{ two() }`
   and `() -> two()` are refused as `return two()` is.
2. **An `if` or `??` as the reply: the spread outside it.** `return ...if (c) a() else b()`,
   `return ...(t ?? two())`. The conditional's value is several values, spread where it's placed
   into the reply; each branch is a value of the `if`, placed nowhere, and takes no `...`.
   `if (c) ...a() else ...b()` is refused. That the lowering treats each branch's value as the
   whole reply (src/call_types.js `markTupleIfs`) is how it's built, not a placement.
3. **A destructure's source: the tuple, or a tuple built.** `x, :k = t`, `y, :k = two()`: on
   the right the tuple isn't placed into one, it is the tuple. A right side of several items builds
   one, and a spread places its values there, as in a call's args (`...tuple = ...list, 4`,
   list-spread-and-gather-2026-12-23.md): `_, :k, ...rest = ...t, z: 3`. `x, :k = ...t` is that
   build's one-item case, as `[...t]` is a List's, and is accepted; it is `x, :k = t`.
   - **A named field written twice: the later one wins,** as in a JavaScript object spread:
     `...t, z: 3` with `t` holding `z` is `t`'s values with `z: 3`, a merge. The pipe's named
     override (`two() |> h(k: "b")`) is the same rule.
4. **A List literal takes it, one tuple as several:** `[...t]` is a List of `t`'s positionals, as
   `[...t1, ...t2]` is, matching `f(...t)` and `return ...t`. Supersedes, in
   `list-spread-and-gather-2026-12-23.md`, "`[...t1]` is ceremony, and refused". `[t]` is a
   compile error when `t` holds several values or none (`()`), a List's elements being values;
   `[...t]` of one value is `[t]`, and of `()` is `[]`, a spread of any count never an error.
5. **A term spread in a reply or a call's args is its fields,** as in a bind:
   `return ...p` replies `(x: 1, y: 2)`, `show(...p)` is `show(x: 1, y: 2)`. Taking a term apart
   gives a plain tuple, or a single value. The pipe adds no `...`, so `p |> show` passes `p` whole.

6. **`[...t]` with a named slot in `t` is refused:** a List's elements are values, and a named
   one would be dropped silently. Supersedes, in `list-spread-and-gather-2026-12-23.md`, "their
   named fields dropped". `[...xs]` of a List is its elements, a copy; `[...xs, 3]` concatenates.
7. **A reply of one named value takes the spread:** `nm = () -> { return a: 1 }` is forwarded
   `return ...nm()`, and `return nm()` is refused. One named value is a tuple; "one value needs no
   spread" is one positional value. A term is one value, replied whole without `...`, its fields
   with it (5).
8. **A call replying one value on some paths and none on others** (`{ if (c) { return 1 } }`)
   stands as the reply without `...`, as its own body replies: that value, or `()`.

Item 5 of the earlier Open (`...two()` and `f(...t)` parse and are accepted) is the decision
above, not a question.
