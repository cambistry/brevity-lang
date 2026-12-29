---
created: 2026-12-22
---
# Fix: A file-level call bind read in arithmetic is untyped

Found working `declared-marks-only-a-written-type`.

Problem: every name should be typed (notes/every-name-is-typed-2026-12-08.md), but a file-level bind
of a call, read in arithmetic in a handler's reply, leaves the arithmetic without a `ty`, and the
reply check refuses it:

```brevity
sq = (x Integer) -> x * x
r = sq(1)
@go = { return r + 1 }
```

Refused: `Reply/return expression requires a type annotation — use 'expr as Type'` (src/validate.js
`checkReplyAnnotations`, `expr.ty` undefined), on `main` (ae0039a88) and the branch alike. The same
read of a file-level `k = j + 1`, `c = if (…) 1 else 0` or `p.a` of a tuple compiles; so does `r =
sq(1)` in a handler, a private function, a class's function or a lambda. The bind itself is typed
`Integer` in the lowered tree (`printContract`: `r Integer`): the arithmetic's typer doesn't reach
the file-level binding of the call's reply.

## Expect

- `r + 1` is typed `Integer` there, as in every other scope, and the source compiles on every
  target.
- A `front` test that the arithmetic's `ty` is set, and a runtime test of the reply, beside
  `__tests__/operators/file_level_rebind.test.js`.

## Closed (2026-12-29)

Merged into `a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read`.
