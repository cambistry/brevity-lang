---
created: 2026-12-28
---
# Fix: a lambda in an inherited function has no arm row

Found probing `the-js-codegen-sends-every-call-by-its-to`; `main` (bfda7852c) has it too.

Problem: a subclass that inherits a function holding a lambda doesn't compile on js or erlang; rust
compiles it. The same function on the parent alone compiles everywhere.

```brevity
Box = (n Integer) -> *{
  @who = { return "box" }
  @inLambda = { f = () -> Box(n + 1); c = f(); return c.who() }
}
Sub = Box ^ (n Integer) -> *{
  super(n)
  @who = { return "sub" }
}
@go = { s = Sub(1); return s.inLambda() }
```

| | js | erlang | rust |
|---|---|---|---|
| `main` | `a function value with no row in the arm table (:inLambda:f)` | the same | compiles |

The arm table has the lambda's row for `Box` and none for its copy in `Sub`.

Expect: it compiles on every target; `go` replies `"box"`.

## Work

1. The lambda's row for each actor the function is inherited into.
2. A runtime test on every target: `go` replies `"box"`, and the same with `class(n + 1)` in the
   lambda replies `"sub"` (`__tests__/self/class_inherited.test.js` holds the other `class(…)`
   places).

## Closed (2026-12-29)

Merged into `two-function-values-share-an-address-or-have-none`.
