---
created: 2026-12-31
branch: t/fix-a-handler-s-local-function-granted-a-file-cell-from-a-lambda-fails
---
# Fix: a handler's local function granted a file's cell from a lambda in the handler fails

From the review of `an-event-handler-can-t-write-a-public-cell` (2026-12-31): the grant made in the
handler's body works; made in a lambda in it, it errors on js and erlang and doesn't build on rust. On
`main` (748ed2e87) and `t/a-write-is-allowed-or-refused-alike-wherever-it-is` alike.

Problem:

```brevity
count *Integer = 0
@viaLam! = {
  inc2! = (target *Integer) -> { target <- target + 1 }
  f! = () -> { inc2!(*count) }
  f!()
  return count
}
```

```
→ { id: '1', op: 'viaLam!', fr: 'c' }
js, erlang  ← { id: '1', ex: { 'viaLam!': 'error' }, to: 'c' }
rust        doesn't build: error[E0308]: mismatched types
```

Expect: `{ id: '1', re: 1, ty: 'Integer', to: 'c' }` on every target.

Tests: in `__tests__/functions/local_function_given_a_cell.test.js`, every target.
