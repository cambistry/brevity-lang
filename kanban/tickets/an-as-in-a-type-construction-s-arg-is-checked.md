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
