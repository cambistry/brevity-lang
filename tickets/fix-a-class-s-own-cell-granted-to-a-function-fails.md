---
created: 2026-12-31
branch: t/fix-a-class-s-own-cell-granted-to-a-function-fails
---
# Fix: a class's own cell granted to a function (`inc!(*k)`) fails on every target

From the review of `an-event-handler-can-t-write-a-public-cell` (2026-12-31). That child gives a
handler's own function a file's cell by its address (src/entry_grants.js `ownCell`); a class's own cell,
granted to a function declared in a handler or at the class's level, errors. On `main` (748ed2e87) and
`t/a-write-is-allowed-or-refused-alike-wherever-it-is` alike.

Problem:

```brevity
K = () -> *{
  k *Integer = 0
  @go! = {
    inc2! = (target *Integer) -> { target <- target + 5 }
    inc2!(*k)
    return k
  }
}
kk = K()
@inClass! = { return kk.go!() }
```

```
→ { id: '1', op: 'inClass!', fr: 'c' }
js, erlang, rust  ← { id: '1', ex: { 'inClass!': 'error' }, to: 'c' }
```

The same with `inc2!` declared at the class's level (`k *Integer = 0`, `inc2! = (target *Integer) -> …`,
`@go! = { inc2!(*k); return k }`).

Expect: both reply `{ id: '1', re: 5, ty: 'Integer', to: 'c' }` on every target, the grant holding the
instance's cell as a file's own grant holds the file's.

Tests: both in `__tests__/functions/local_function_given_a_cell.test.js`, every target.
