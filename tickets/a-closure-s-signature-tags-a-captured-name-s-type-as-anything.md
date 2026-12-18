---
created: 2026-12-18
---
# A closure's signature tags what it computes from a captured name `Anything`

Found working `an-overload-that-reads-its-function-s-names-is-no-value`; the same on `main`
(2bfac507).

```brevity
@plain = (n Integer) -> {
  g = (x Integer) -> x + n
  return &g
}
```

`plain(10)` replies `#<:plain:g>`, tagged `["%f", { args: ["Integer"], re: ["Anything"] }]`: `x + n`
is an Integer, but the signature is worked out from the lambda alone, where the captured `n` has
no type. The same for an overload that reads its function's names (on that ticket's branch).
Without the capture, `(x Integer) -> x + 1`, it's `re: ["Integer"]`.

Want: the signature's reply typed as the body is, captures included, with a test on every target.
