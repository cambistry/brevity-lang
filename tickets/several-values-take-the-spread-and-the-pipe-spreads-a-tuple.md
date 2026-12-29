---
created: 2026-12-28
assigned: christohersmbp3
commit: https://github.com/cambistry/brevity-lang/compare/main...t/several-values-take-the-spread-and-the-pipe-spreads-a-tuple
---
# Several values take the spread, and the pipe spreads a tuple

notes/several-values-take-the-spread-2026-12-28.md (the user). Several values are placed in a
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
