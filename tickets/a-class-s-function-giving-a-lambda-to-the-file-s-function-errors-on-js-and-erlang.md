---
created: 2026-12-20
---
# A class's function giving a lambda to the file's function errors on js and erlang

Found working `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names`
(2026-12-20), on `main` (165220cf9); that branch changes only rust.

```brevity
called = (p (Integer) -> (Boolean), k Integer) -> p(k + 1)
C = (n Integer) -> *{
  @noCap = { called((x Integer) -> x > 2, n) }
  @cap = { called((x Integer) -> x > n, n) }
}
@noCap = (n Integer) -> {
  c = C(n)
  return c.noCap()
}
```

Problem: `{ noCap: 3 }` and `{ cap: 3 }` (through `c.cap()`) reply `ex: error` on js and erlang,
whether the lambda captures or not. Rust replies `true`. The class's own lambda, called in place
(`g = (x Integer) -> x > n`, then `g(n + 1)`), replies `true` on every target.

Expected: `true` on every target, with a runtime test.
