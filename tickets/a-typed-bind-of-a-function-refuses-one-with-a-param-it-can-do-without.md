---
created: 2026-12-29
---
# Fix: a typed bind of a function refuses one with a param it can do without

Left by the review of `a-call-s-args-are-checked-in-only-some-places` (2026-12-29): its item 4 lets a
lambda with a default serve a param's slot that gives none, and not a typed bind's.

Problem: this is refused, on `main` and on `t/the-compiler-refuses-what-doesn-t-fit`, and the message drops
the optional group:

```brevity
@go = { f () -> (Integer) = (x Integer = 1) -> x; return f() }
\ function signature mismatch: expected () -> (Integer), got (Integer) -> (Integer) (line 1)
```

## Expect

1. **A typed bind of a function type is judged as a param's slot is** (`assignable`'s `clauseFits`, which
   reads `%opt`): `@go` compiles and replies `1`. A param it can't do without is still refused.
2. **The refusal shows the function's type as written,** its optional group kept (`([Integer]) -> (Integer)`).
   Find the check saying "function signature mismatch" and why it doesn't go through `assignable`.

Tests: a `front` test of the refusal; `@go` run on every target.
