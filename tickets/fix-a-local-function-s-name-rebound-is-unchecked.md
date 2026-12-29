---
created: 2026-12-29
---
# Fix: a local function's name rebound is unchecked, or an internal error

Found working `rust-a-destructure-rebinding-a-name-is-an-internal-error` (2026-12-29), on `main` too
(fa0ef06b6).

Problem: a bind of a function literal is skipped by the rebind check (`checkRebind`, src/validate.js:
`s.value?.type === 'Function'`), so a local function's name takes no type there.

```brevity
@g = {
  f = (x Integer) -> x
  f = 1                        \ compiles: a rebind of a function's name to an Integer
  return 2
}
@h = {
  f = (x Integer) -> x
  f = (y Integer) -> y + 1     \ "a function value with no row in the arm table (:h:f)", an internal error
  return f(1)
}
```

A param of a function type rebound to a value is refused (`Cannot bind 'f' to a value that is Integer: a
rebind keeps the name's type, (Integer) -> (Integer)`), on `t/every-name-and-call-has-its-type`.

Expect: a local function's name keeps its type as any name does: `f = 1` refused with the rebind's
message; `f = (y Integer) -> y + 1`, a function of the same type, either compiles and replies `2`, or is
refused by a rule (a function's name bound once), not an internal error.

Tests: a `front` test of each; a runtime test of the second on every target if it compiles.
