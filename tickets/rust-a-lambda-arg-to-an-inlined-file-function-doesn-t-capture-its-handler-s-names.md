---
created: 2026-12-20
---
# Fix: rust: a lambda arg to an inlined file function doesn't capture its handler's names

Found working `rust-a-lambda-in-a-local-function-passing-its-function-param-to-a-list-function-doesn-t-build`
(2026-12-20), on `main` (165220cf9) and that branch alike.

```brevity
deep = (p (Integer) -> (Boolean), k Integer) -> {
  inner = (m Integer) -> List.filter([m, m + 1], &p)
  return inner(k)
}
@deepFile = (n Integer) -> deep((x Integer) -> x > n, n)
```

Problem: js and erlang reply `re: 4, ty: ['%t', 'List', 'Integer']` to `{ deepFile: 3 }`. Rust
doesn't build: E0425, `n` not found. The lambda's arm reads `n` (`&x > &n`) with no capture of
it stored: the lambda is an arg of `deep`'s call, inlined into the handler, and that path doesn't
store what an arg lambda captures.

Expected: `4` on every target, with a runtime test; and the same through a local function, and
with the lambda called directly in `deep` (`p(k)`), to see which the gap reaches.
