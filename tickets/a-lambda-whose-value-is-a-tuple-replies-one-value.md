---
created: 2026-12-24
---
# Fix: a lambda whose value is a tuple replies one value

From `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time`'s probe (2026-12-24); on `main` too.

Problem:

```brevity
@go = (m Integer) -> {
  f = () -> (5, 6)
  x, y = f()
  return x + y
}
```

`{ go: 1 }`: js and rust `ex: "Arity mismatch: 'y': the destructure got 1 values for 2"`; erlang
`re: 11` (right). It compiles on every target. `f = () -> { return 5, 6 }` replies `11` on each,
rightly.

A tuple written as a lambda's value is its reply's slots, as `-> (k, b: 1)` is a handler's
(src/validate.js spreadObjectReturns), but today it isn't spread for an expression lambda.

## Expect

- `f = () -> (5, 6)` then `x, y = f()` replies `11` on every target.
- A `front` test of the lowered form; one runtime test per target.

## Closed (2026-12-29)

Merged into `rust-a-local-function-s-reply-is-lost-or-doesn-t-build`.
