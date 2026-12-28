---
created: 2026-12-28
blocked: design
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

## Open (the note's, the user's)

1. A tail value and a lambda's body replying several values: `{ ...two() }`, `() -> ...two()`.
2. An `if`/`??` as the reply whose branches reply several: the spread outside or in each branch.
3. A destructure's source: `x, :k = t`, or `x, :k = ...t`.
4. A lone `[...t]` in a List literal.
5. A term spread in a reply or a call's args (`return ...p`, `f(...p)`).

These go to the user before code (central design: the wire's reply and args).

## Blocked (2026-12-28)

Waits on the user: the note's open items (notes/several-values-take-the-spread-2026-12-28.md,
Open 1–4 and 6; 5 is the Work above). Central design, the wire's reply and args, so no defaults.
Nothing built; no branch.

1. **A tail value, a lambda's body, replying several values.** `{ ...two() }` and `() -> ...two()`,
   as `return` takes it; or `{ two() }` stays. Leaning: `...` there too: a tail value is the
   reply, and one rule for every reply.
2. **An `if`/`??` reply whose branches each reply several.** `return ...if (c) a() else b()` (the
   spread outside, the `if`'s value several values), or `if (c) ...a() else ...b()` (in each
   branch). Leaning: outside: the `if` is one expression whose value is several, spread where it
   lands, as `...two()` is.
3. **A destructure's source.** `x, :k = t`, as today, or `x, :k = ...t`. Leaning: `x, :k = t`:
   a destructure takes the values apart by name and place; it places nothing in a reply or args.
4. **A lone `[...t]` in a List literal.** Leaning: the form, a List of `t`'s values; `[t]`, `t`
   holding several values, refused as a reply or args are.
5. **A term spread in a reply or a call's args** (`return ...p`, `f(...p)`, `p` a `Point`): its
   fields, as in a bind, or refused. Leaning: its fields: `...v` is `v`'s values by its type, the
   note's one rule, with the term the case where it isn't identity.

Next: the answers written into the note (its Open), then the Work as written, from `main`.
