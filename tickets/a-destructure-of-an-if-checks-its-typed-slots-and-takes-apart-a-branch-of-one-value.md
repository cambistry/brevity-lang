---
created: 2026-12-24
---
# Fix: A destructure of an `if` doesn't check its typed slots, or take apart a branch of one value

From `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time`'s review (2026-12-24);
both on `main` too.

Problem:

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
one = () -> { return 9 }
@rest = (m Integer) -> {
  x, ... = if (m == 0) pair() else one()
  return x
}
@restValue = (m Integer) -> {
  x, ... = if (m == 0) pair() else 5
  return x
}
@typed = (m Integer) -> {
  x Text, y Integer = if (m == 0) pair() else other()
  return y
}
```

| Op | js | erlang | rust | expect |
|---|---|---|---|---|
| `{ rest: 1 }` | `re: 9` | `re: 9` | `ex: "Arity mismatch: 'x': the destructure got 0 values for 1"` | `re: 9` |
| `{ restValue: 1 }` | `ex: "… got 0 values for 1"` | `ex: error` | `ex: "… got 0 values for 1"` | `re: 5` |
| `{ typed: 1 }` | `re: 4` | `re: 4` | `ex: "as Text: got Integer"` | refused at compile |

- A rest over a branch of one value: the `if` is marked `tuple` (src/call_types.js
  markTupleIfs, a union with a shape in it), and a branch's one value isn't made a tuple of one
  where it's taken whole. rust's `else one()` and every target's `else 5` drop it.
- A typed slot no branch holds compiles: `x Text, y Integer = pair()` is refused at compile, rightly
  (`Cannot bind 'x Text' to 'pair()' — it can return Integer there`), and the `if`'s isn't
  (src/validate.js checkAnnotationCovers reads a call's paths, not the `if`'s branches).

## Expect

- `{ rest: 1 }` and `{ restValue: 1 }` reply `9` and `5` on every target: a branch of one value,
  taken whole, is a tuple of that value, decided in the front end.
- `x Text, y Integer = if (…) pair() else other()` refused at compile, as the call's form is,
  each branch's slot checked.
- A `front` test of each refusal and of the branch's form; a runtime test on every target.

## Closed (2026-12-29)

Merged into `a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`.
