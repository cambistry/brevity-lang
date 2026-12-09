---
created: 2026-12-09
---
# A lambda local replying a captured List, or calling a captured actor

Follow-up of `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error`,
from its review. Each in a script of its own, called with 4, that ticket's branch merged onto
`main` 96b97b5c. On `main` alone each fails on every target.

```brevity
Box = *{ @who = { return "box" } }
@list = (n Integer) -> {
  xs List[Integer] = [n, 2]
  p = () -> { return xs }
  return p()
}
@actor = (n Integer) -> {
  b = Box()
  p = () -> { return b.who() }
  return p()
}
@passed = (n Integer) -> {
  ys List[Integer] = List.map([1, 2], (x Integer) -> { return n })
  return ys
}
@float = (n Integer) -> {
  x Float = 1.5
  p = () -> { return x }
  return p()
}
```

| | js | erlang | rust |
|---|---|---|---|
| `list`, wanted `[4, 2]` | the List as held: `{ head: 4, tail: { head: 2, tail: [] } }` | `[4, 2]` | `[4, 2]` |
| `actor`, wanted `'box'` | `ex: { go: 'error' }` | fails (not read) | a wrong reply, tagged `Text` |
| `passed`, wanted `[4, 4]` | `[4, 4]` | `[4, 4]` | refused: "rust: a map's function has no value to map to" |
| `float`, wanted `1.5` | `1.5` | `1.5` | cargo: ``expected `f64`, found `BvDecimal` `` |

- `list` on js is a lambda's reply going out as held, as
  `js-a-term-value-as-a-function-s-value-replies-its-in-memory-form` (Queued) found for a function's
  value: check it against that branch first.
- `float`: isolate first. `main` gives the same cargo error; it may be the bind `x Float = 1.5`,
  not the capture.
- `passed`: an unbraced `(x Integer) -> n` wasn't run.

Want: each replies as wanted on every target. Tests: the four, every target.
