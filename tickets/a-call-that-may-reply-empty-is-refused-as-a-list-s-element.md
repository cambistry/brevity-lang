---
created: 2026-12-28
---
# A call that may reply `()` is refused as a List's element

From the third review of `a-body-s-trailing-statement-as-its-value-is-decided-once`. The same on `main`.

```brevity
f = (c Boolean) -> { if (c) { return 5 } }
@go = (c Boolean) -> { return [f(c)] }
```

It compiles, where `x = f(c)` is refused; `go(false)` replies `ex` on every target. `()` is no
value, so a call that may reply it is refused wherever a value is wanted: a List's element, as
a bind's value.
