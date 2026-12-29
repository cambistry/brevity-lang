---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/several-values-take-the-spread-and-the-pipe-spreads-a-tuple
---
# Several values should take the spread, and the pipe should spread a tuple

notes/several-values-take-the-spread-2026-12-28.md (the user).

Today (on `main`): `return t`, `return two()` and `f(t)` forward several values with no `...`; `...two()` and
`f(...t)` are refused.

Expect: several values are placed in a
reply or a call's args only by `...`; standing alone, a tuple or a call of several values is an
error. The pipe spreads its left side when it is a tuple, never a value or a term.

```brevity
two = () -> { return 1, k: "a" }
accepts_two = (a Integer, k: Text) -> a
@held = {
  ...t = two()
  return ...t                          \ the form
}
@direct = { return ...two() }
@call = { return accepts_two(...two()) }
@piped = { return two() |> accepts_two }   \ accepts_two(...two())

return t                               \ refused: t holds several values
return two()                           \ refused
accepts_two(t)                         \ refused
accepts_two(two())                     \ refused
Point(x: 1, y: 2) |> describe          \ describe(Point(x: 1, y: 2)): a term piped stays whole
```

## Work

Expect:

- Parse `...call()` (a parse error today) and accept `f(...t)` (refused today), in a reply and a
  call's args.
- Refuse, with the slot and its line: a held tuple standing alone as the reply or as a call's
  args (`return t`, `f(t)`), and a call of several values so (`return two()`, `f(two())`).
- `...v` is `v`'s values by its type: a tuple's slots; any other value itself, never an error; a
  term's fields where the note says (its open item 6 is the user's).
- The pipe: a left side of several values spread as the leading args, positional before the
  call's own, named merged, the call's own winning (`two() |> h(k: "b")`); one value, a term
  included, placed as itself.
- `slotTag`'s `whole` kind goes, with its emitters (js `BvObject.shapeTy`, erlang
  `bv_object_ty_`, rust `bv_object().ty()` in `genTyBody`/`genRustTyBody`): no field typed by a
  tuple reaches the tags; every forward is a spread, tagged as
  `the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag` lowers a spread's tag. `tagSlots`'
  internal error then covers every field.
- Respell the tests, fixtures, docs (`LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`) and Brevity
  sources in the repo (`kanban/bv` included) that forward several values without `...`.
- Supersedes `a-call-s-reply-as-a-call-s-whole-args-is-not-spread-into-them` (Inbox): its
  `Box(made())`/`add(two())` are refused here, their forms `Box(...made())`/`add(...two())`.

## Tests

- `front`: each refusal, with its line; the pipe's lowering (several values spread, a term and a
  plain value whole, named override); `...v` of a plain value is `v`.
- Runtime, every target: `return ...t`, `return ...two()`, `f(...t)`, `f(...two())`, the pipe with
  a tuple, with a term and with one value, and the named override.

## Decisions (the user, 2026-12-28)

notes/several-values-take-the-spread-2026-12-28.md, "Where the spread goes": `...` goes where a
tuple's values are placed into another (a reply, a call's args, a List literal), nowhere else.

1. A tail value and a lambda's body take it: `{ ...two() }`, `() -> ...two()`; `{ two() }` and
   `() -> two()` refused, with the slot and its line.
2. An `if`/`??` as the reply: the spread outside, `return ...if (c) a() else b()`,
   `return ...(t ?? two())`; `if (c) ...a() else ...b()` refused.
3. A destructure's source: the tuple (`x, :k = t`, `y, :k = two()`), or a tuple built, a spread
   placing values in it (`_, :k, ...rest = ...t, z: 3`); `x, :k = ...t` is accepted, as
   `x, :k = t`. A named field written twice: the later one wins (`...t, z: 3` merges), as the
   pipe's override does.
4. A List literal: `[...t]` the form, of any count (`[...t]` of one value is `[t]`, of `()` is
   `[]`); `[t]` a compile error when `t` holds several values or none. The List note's "`[...t1]`
   is ceremony, and refused" goes.
5. A term spread in a reply or a call's args is its fields: `return ...p`, `show(...p)`.

These add to the Work and Tests above: each form a `front` test (the refusals with their line),
and `{ ...two() }`, `() -> ...two()`, `return ...if …`, `[...t]`, `show(...p)` and
`_, :k, ...rest = ...t, z: 3` (`t` holding `z`) a runtime step
on every target.

## Done

- `src/placed_spreads.js` (new, first of the extract passes): each `...` put in the form the later
  passes take: a reply's spread of an expression held first or marked `spreadForward`; a
  conditional or fallback spread as the reply (`return ...if …`, `return ...(a ?? b)`) becomes
  each branch's own spread return; a lambda's `() -> ...x` and a written tuple body; call args
  and the pipe's left side (`piped`, held first where it may be several values); a List element
  spread (`listSpread`).
- Parser: `...expr` in a reply's fields, a tail of `...x`, the pipe's left side as a spread arg,
  and a branch's own `...` refused (`if (c) ...a()`), the spread going outside the conditional.
- `src/validate.js`: several values standing alone refused with the slot and its line (`return t`,
  `return two()`, `f(t)`, `f(two())`, a tail, a lambda's value, a send's reply, `[t]` of several
  or none); `spreadTupleArgs` places each spread arg and List element by its type (a tuple's
  slots, a term's fields, a plain value itself; a List's named slot refused).
- `src/as_check.js`: a plain value's spread is the value (`return ...n`, `(...n, z: 3)`); a merge of
  known shape replies typed slot reads; a union of shapes (a conditional's tuples, `null` among
  them or not) held and forwarded whole.
- `src/shape_holds.js`: `allTuples`, `bindsTuple` (one shape or a union of them, every codegen's
  tuple-bind test), and `tupleAgainstNull` (`t == null` of a held tuple: each target's own
  is-null check, `BvObject.isNull`, `bv_is_null_`, `bv_is_null()`).
- `slotTag`'s `whole` kind gone, with its three emitters; `tagSlots`' internal error covers every
  field.
- A file-level cell holding a tuple is tagged by its shape, statically (it's read by its slots).
- Fixed on the way: rust split an instance's reply bound as a tuple only positionally; erlang's guard return of positionals and named values together dropped the
  named ones (on `main` too); rust read a slot of a held tuple sent as an arg as a BigInt.
- Tests: `__tests__/front/core_types/several_values_spread.front.test.js` (each refusal with its
  line, the pipe's lowering, the List), `tuple_spread.front.test.js` rewritten (a plain value's
  spread is itself), `__tests__/core_types/several_values_spread.test.js` (two runtime describes,
  every target). Held forwards respelled across the corpus; docs in `__tests__/destructure/index.md`
  and `__tests__/operators/index.md` (`## Pipe`).

### Probed

Compiled on js, erlang and rust, branch and `main` (a detached worktree of `origin/main`); run on
js and erlang throughout, rust for every row marked run.

| Shape | `main` | Branch |
|---|---|---|
| `return ...t` (held), handler | ok, all three | ok, run, all three |
| `return t` (held), handler | ok | refused, "placed by '...'" |
| `return ...two()` / `return two()` | old spelling only | new ok, run all three; old refused |
| file fn, class fn, lambda `() -> ...two()` | old spelling only | ok, run |
| tail `{ ...two() }` | old spelling only | ok, run all three |
| `f(...t)`, `f(...two())` | refused, both spellings | ok, run all three |
| typed bind `x Integer = f(...t)` | refused | ok, run |
| pipe of several, `two() \|> show` | refused | ok, run all three |
| pipe override `two(n) \|> h(k: "b")` | refused | ok, run all three (50) |
| term: `return ...p`, `show(...p)`, `p \|> describe` | `p \|> describe` only | ok, run all three |
| `_, :k, ...rest = ...two(n), z: 3` | refused | ok, run all three |
| `x, :k = ...t` | refused | ok, run all three |
| `return ...if (c) two(n) else two(n+1)` | refused | ok, run all three |
| `return ...if (n>3) t else two(0)` (held branch) | refused | ok, run all three |
| `return ...(t ?? two(0))`, `...(maybe(n) ?? two(1))`, `...(m ?? 4)` | refused | ok, run all three |
| a nullable tuple held, `return ...t`, null and not | refused | ok, run all three (`null` replied) |
| a union of shapes, held and forwarded | ok; js tagged the false branch wrong | ok, run, each branch tagged, all three |
| guard returning `1, k: "a"` | erlang dropped `k` | ok, all three |
| `...t = b.mk()` (an instance's reply), `return ...t` | ok | ok, run all three |
| `[...t, ...pair(n), ...e, ...n]` | refused | ok, run all three (`[5,6,5,6,5]`) |
| `[t]` of several, of none; `[...t]` with a named slot | ok / ok | refused, each with its line |
| `return ...n` (plain), `(...n, z: 3)` | refused ("no parts") | ok, run all three |
| `if (c) ...a() else ...b()` | parse error | refused, spread goes outside |

Not probed: the deferred (`-->`) path beyond the lineal form; a remote file's class. Gaps `main`
has too, filed: `a-union-of-shapes-spread-as-a-call-s-args` (To Do), `a-remote-class-s-param-read-gives-no-type-to-an-untyped-bind` (Exterminate).

Decision 4 supersedes `lists-spread-into-and-gather-from-tuples`' "`[...t1]` is ceremony, and
refused": that ticket's edit is the user's.

## Decided (the user, 2026-12-28, in review)

- **`[...t]` with a named slot in `t` is refused,** as built: a value isn't dropped silently. Replaces
  "their named fields dropped" in notes/list-spread-and-gather-2026-12-23.md.
- **A reply of one named value (`{ return a: 1 }`) takes the spread too,** as built: `return ...nm()`,
  `return nm()` refused. One named value is a tuple; "one value needs no spread" is one positional.

Both go in notes/several-values-take-the-spread-2026-12-28.md.

## Sent back from review (2026-12-28)

The note's own examples are right on every target, but piping a held tuple (2) and spreading a
call's term (3). "Main" is the branch's base (cfdd31e55).

```brevity
n *Integer = 0
two = () -> { return 1, k: 5 }
twoP = () -> { return 3, 4 }
one = () -> { return 7 }
none = () -> ()
inc = (a Integer) -> a + 1
add = (a Integer, k: Integer) -> a + k
addP = (a Integer, b Integer) -> a * 10 + b
f3 = (a Integer, b Integer, k: Integer) -> a * 100 + b
wr! = () : (Integer, k: Integer) -> { n <- n + 1; return n, k: 5 }
w2! = () : Integer -> { n <- n * 10; return n }
```

**1. A spread call runs at the wrong time.** `hold` (src/placed_spreads.js) binds a spread's
expression ahead of the whole statement, wherever in it the spread is:

| Shape | Should | Branch |
|---|---|---|
| `repeat while (add(...wr!()) < 9) { i <- i + 1 }` | call `wr!` each time round | once, before the loop: never ends |
| `x = m ?? add(...wr!())`, `m` 4; `m ?? (wr!() \|> add)` | `n` stays 0 | `n` is 1 |
| `b = c and add(...wr!()) == 6`, `c` false; the pipe's too | `n` stays 0 | `n` is 1 |
| `f3(w2!(), ...wr!())` | `w2!` first: `1` | `wr!` first: `1001` |

The same with a plain call (`inc(wr1!())`, `f2(w2!(), wr1!())`) is right. An `if`'s branch, a
loop's body and a lambda's are right.

**2. Regressions:**

| Shape | `main` | Branch |
|---|---|---|
| `...t = twoP(); return t \|> addP` | `34` | refused, "'t' holds several values, standing alone" (`placed` returns a piped name unflagged: a name isn't in `SEVERAL`) |
| `...t = two(); return t \|> three(z: 3)`, `t \|> c.f()` | refused | refused: the same cause |
| `x Integer = one() \|> inc`, `x *Integer = …`, in the file or a class body | `8` | "No type for this Identifier" |
| `g = (a Integer = one() \|> inc) -> a` | `8` | "internal: a spread's value with no statement to hold it before" |
| `@go = () -> "v {{ one() \|> inc }}"` | right | js: "Cannot read properties of undefined (reading 'type')"; erlang: `re` empty |
| a file's `...ft = two()`, replied | rust: `return ft` right | rust: `return ...ft` doesn't build (on `main` neither) |
| `run = (f () -> (Integer, k: Integer)) -> { ...t = f(); return ...t }` | rust: `[1, { k: 5 }]` | rust: `[1, { k: null }]` |

**3. New forms that don't work:**

| Shape | Branch |
|---|---|
| `return ...f()`, `f` a param or a local holding a function value | every target: "internal: a reply slot reached … codegen with no tag" |
| `return add(...f())`, `f` a param | rust: `ex` |
| `add(...two())` in a file-level bind, a class body | "Got 1 positional" |
| the same in a param's default | internal error, as in 2 |
| the same in a `{{ }}` | as in 2 |
| `return ...mk()`, `mk` replying a term; `...Pt(x: 1, y: 2)`; `...d.p()`; `{ ...mk() }`; a branch of `return ...if` | `ty: ':Pt'`, the term whole; `return ...p` is its fields (decision 5) |
| `return ...none()`, `{ ...none() }`, `() -> ...none()` | "'()' is not a value"; `...e = none(); return ...e` is right |
| `...t = twoP(); return [...t]` | `ty` a List of `[Integer, Integer]` pairs; as a `List[Integer]` arg, refused as `List[(Integer, Integer)]`. Declared `xs List[Integer] = [...t]`, right |
| `[...xs]`, `xs List[Integer]` | `[[1, 2]]`; a copy, by the List note; `[...xs, 3]` refused. Build it, or refuse it |
| `f = (1 -> ...two(), else -> ...two())` | refused as a bind's spread; `1 -> { return ...two() }` is right |
| `if (c) addP(...twoP()) else 0` as a value | erlang: "the destructure got 2 values for 1"; with `...t` held first, right |

Nit: `return v |> (1 -> two(), …)`'s refusal names `__clauses0()`, which nobody wrote.

**4. Gaps, the same on `main`:**

| Shape | Wrong on |
|---|---|
| `if (c) (5 \|> inc) else 0` (`(one() \|> inc)`, `(two() \|> add)` alike) | every target: "Got 2 positional", the piped value placed twice; right in braces |
| `x Integer = if (c) add(1, k: 5) else 0` | erlang: "Unsupported Erlang expression: NamedArgsBag" |

Before readying again:
1. Each spread's call runs where it's written: in order with the args beside it, and only when it's
   reached (a loop's condition, `??`, `and`, `or`). The pipe's left side the same.
2. The regressions in 2, each a runtime test on every target.
3. The forms in 3, each a test: runtime where codegen reads it.
4. The two decisions above in the note.
5. The two gaps in 4: checked for tickets, and filed (Exterminate) where there's none.
6. `main` merged: `__tests__/syntax/mutation.test.js` conflicts.

Not checked in this review: remote services, overloaded functions, `-->` bodies, the test suite; on
rust, the pipe's regressions in 2.

## Answered (2026-12-28)

1. **A spread's call runs where it's written.** The call holding a spread is a block in its own
   place (`BlockExpr`, src/placed_spreads.js): each arg before the spread held, then the spread's
   value, then the call. A loop's condition, `??`, `and`, `or` and an `if`'s branch run it only
   when they're reached. A block that is the first value its statement runs (a bind's, a reply's
   one value) is held ahead of the statement, in the same order. The pipe's left side the same.
   Each target generates a `BlockExpr` (js an IIFE, erlang `begin … end`, rust a block), deciding
   nothing. Tests: `__tests__/core_types/spread_where_written.test.js` (every target); front, "a
   spread's call, where it's written".
2. **The regressions:** a held name piped is spread (`placed`); a pipe's or spread's value in a
   file's, a class body's bind and a param's default is typed and held there (as_check visits a
   default with the function's env); a hole the same; rust replies a file's `...ft`; rust tags a
   held tuple from a call through a function value by its type (`BvObject::tagged`). Tests:
   `__tests__/core_types/spread_forms.test.js`, its first describe.
3. **The forms:** a call through a function value forwards by its reply's type, its own function
   first where it has one; a term a call gives, spread as the reply, is held and its fields
   replied (src/validate.js `holdTerm`); `...none()` replies `re: []`; a List's element is typed by
   what it places, a tuple's slots or a List's elements, and a List spread in a List is the
   concatenation of its runs; an overload's clause takes the spread; erlang's `if` value with a
   spread or named args generates them through `genExpr`. Tests: `spread_forms.test.js`, its second
   describe, and front "the spread of each kind of value". The nit: the clause list's refusal reads
   "This gives several values…", naming nothing unwritten.
4. **The decisions** are items 6 and 7 of the note's "Where the spread goes". Item 8, the same
   commit: a call replying one value on some paths and none on others (`{ if (c) { return 1 } }`)
   stands as the reply without `...`, as `main` replies it (`__tests__/functions/void_return.test.js`).
5. **The gaps in 4, fixed here, so not filed:** the pipe's splice was made again when a parse
   backtracked over it (`if (c) (5 |> inc)`); it's spliced once per `|>` (src/parser.js
   `splicePipedValue`). The erlang `NamedArgsBag` in an `if`'s value goes through `genExpr`.
6. `main` merged; the `mutation.test.js` conflict kept both sides' accepted forms.

The matrix's runners (`__tests__/types/reply_shapes.js`) forward each shape's reply with `...`,
but a term replied as itself (every form but `named`).

### Probed

Each shape compiled on js, erlang and rust, on the branch and on `main` (2b2ed6dd0), and run on
the branch on all three by `spread_forms.test.js` and `spread_where_written.test.js`.

| Shape | `main` js / erlang / rust | Branch js / erlang / rust |
|---|---|---|
| `t \|> addP`, `u \|> three(z: 3)`, `u \|> c.f()`, `t`, `u` held tuples | refused, "a tuple's slot holds one value" | `34`, `9`, `5` on each |
| `x Integer = one() \|> inc` in a class body, `y *Integer` there, a file cell, a default | refused, parse (no `...` in the script) | `8` each, on each |
| a file's `...ft` replied | refused | `[1, { k: 5 }]` on each |
| `"v {{ one() \|> inc }}"`, `"v {{ add(...two()) }}"` | refused | a hole reference on each |
| `return ...run(&two)`, `run` holding `f()`'s tuple | refused | `[1, { k: 5 }]` on each |
| `if (c) (5 \|> inc) else 0`, `(one() \|> inc)`, `(two() \|> add)` | "Got 2 positional" / the same / the same | `6`, `8`, `6` on each |
| `if (c) add(1, k: 5) else 0` | right / NamedArgsBag / right | `6` on each |
| `return ...viaP(&two)`, `argP(&two)`, `f = &two; return ...f()` | refused | `[1, 6, { k: 5 }]`, `[1, { k: 5 }]` on each |
| `add(...two())` in a file cell, a class body, a default | refused | `6` each, on each |
| `return ...mk()`, `...Pt(x: 3, y: 4)`, `...d.p()`, `{ ...mk() }`, `...if (c) mk() else Pt(…)` | refused | `{ x, y }`, `ty: { x: 'Integer', y: 'Integer' }` on each |
| `return ...none()`, `{ ...none() }`, `() -> ...none()` | refused | `re: []` on each |
| `[...t]`, `size([...t])`, `[...xs]`, `[...xs, 3]` | refused | `[3, 4]`, `2`, `[1, 2]`, `[1, 2, 3]`, Lists of Integer, on each |
| `(1 -> ...two(), else -> ...twoP())` | refused | `[1, { k: 5 }]`, `[3, 4]` on each |
| `if (c) addP(...twoP()) else 0` | refused | `34` on each |
| a spread's call in a loop's condition, `??`, `and`, `or`, beside other args, in a List | refused | runs where written, in order, on each |
| `return retPrivate(c)`, replying `1` or `()` | `[]` when false | the same |

`main` refuses every spread in these places (it has no `...` there), so beside the branch it shows
only that the forms are new; the regressions in 2 were checked against `main`'s own spelling of
each in the review's table. Not probed: remote services, `-->` bodies, overloaded functions beyond
the clause list.
