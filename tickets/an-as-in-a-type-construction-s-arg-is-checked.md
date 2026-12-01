---
created: 2026-11-28
---
# An `as` in a type construction's arg should be checked

Probed 2026-11-28, js, on `main`:

```brevity
type Ticket(status: Text, n: Integer)
bump = (t Ticket, k Text) -> Ticket(status: t.status, n: k as Integer)
```

compiles, though `x = k as Integer` is "Cannot render Text as Integer — no such rendering, so
this 'as' can only fail". Called with `"x"`, the write it feeds succeeds: the `as` neither
fails at compile time nor at runtime.

Want: an `as` in a construction's arg, positional or named, is checked and lowered as an `as`
anywhere is (`src/as_check.js`).

## Done (2026-11-29)

- `src/validate.js` (`hoistArgAs`): a type construction's args, positional and named, are
  hoisted as a call's are, so the `as` in one is bound, judged at compile time (`Text as
  Integer` is an error) and checked at run time (2.5 fails, and the call fails with it). It was
  dropped: the field took the value unrendered.
- Tests: `__tests__/keywords/as_in_args.test.js` (every target).
