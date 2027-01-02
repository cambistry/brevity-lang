---
created: 2026-12-30
branch: t/fix-a-call-replying-one-named-value-given-to-a-builtin-compiles-and-fails-as-it-runs
---
# Fix: a call replying one named value, given to a builtin, compiles and fails as it runs

Found reviewing `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch` (2026-12-30); `main` 45ea535e2 has it.

Problem: a call whose reply is one named value, given straight to a builtin, compiles and errors at run time,
on js and erlang, a local's call and an own function's alike. Bound first, the same call is refused.

```brevity
topN = (x Text) : (k: Text) -> { return k: Text.before(x, ":") }
@named = (l Text) -> {
  keyOf = (x Text) : (k: Text) -> { return k: Text.before(x, ":") }
  return Text.size(keyOf(l))       \ compiles; "bc: 1": js, erlang an error
}
@namedTop = (l Text) -> Text.size(topN(l))   \ the same
@bound = (l Text) -> {
  v = topN(l)                      \ refused: 'v' needs a type: nothing gives its value one
  return Text.size(v)
}
```

## Expect

The builtin's arg is judged as the bind is: one rule for what a reply of one named value is in a
value's place, decided in the front end, and either the call is refused as `v = topN(l)` is or it
gives `2` on every target. The rule is the user's to confirm (notes/several-values-take-the-spread-2026-12-28.md).

Tests: a `front` test of the refusal (or a runtime test of the value on every target), for a local's
call and an own function's.

## Done

Commit 70179081c on `t/fix-a-call-replying-one-named-value-given-to-a-builtin-compiles-and-fails-as-it-runs`.

- **The rule:** a reply of one named value is refused in a value's place. The note already decides this (notes/several-values-take-the-spread-2026-12-28.md, 7: "One named value is a tuple"; `return nm()` is refused), so the builtin's arg is judged as `v = topN(l)` is.
- **Cause:** a built-in's args are one-value places (validate.js `BUILT_IN_CALLS`), but `Text.size`, `List.size` and `Map.size` lower to a `SizeExpr` with one `arg`, which no place named. Every other built-in I tried already refused it: `Text.upper(topN(l))`.
- **Fix:** src/validate.js adds a `SizeExpr`'s `arg` to the one-value places. The message is the one a bind's gets: "'topN()' replies k: Text, and this takes one value (line 3)".
- **Tests:** `front/core_types/one_value_places.front.test.js` checks an own function's call and a local's, one source each.

### Probed

| Case | front end |
|---|---|
| `Text.size(topN(l))`, `Text.size(keyOf(l))`, branch (main compiles, per the ticket) | refused |
| `Text.upper(topN(l))`, branch (main not probed) | refused |
| `Text.size(top1(l))` with `top1` replying `: Text`; `List.size(l)`, branch | compiles |
| tests: front; js | 6050; 5136 passed, shuffled |

The runtime behaviour on main (an error on js and erlang) is the ticket's; not probed again.
