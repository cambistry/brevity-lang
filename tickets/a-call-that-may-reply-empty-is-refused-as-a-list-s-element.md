---
created: 2026-12-28
---
# Fix: A call that may reply `()` is accepted as a List's element

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`. The same on `main`.

Problem: this compiles:

```brevity
f = (c Boolean) -> { if (c) { return 5 } }
@go = (c Boolean) -> { return [f(c)] }
```

`x = f(c)` is refused, rightly; `go(false)` replies `ex` on every target.

Expect: `()` is no value, so a call that may reply it is refused at compile time wherever a value is
needed: a List's element, as a bind's value.

## Closed (2026-12-29)

Merged into `a-place-for-one-value-takes-several-or-none`.
