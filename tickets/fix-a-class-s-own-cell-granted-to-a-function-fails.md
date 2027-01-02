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

## Done

- **Cause:** the grant was lowered right (`CellAddress`), and rendered `#<:~k>`. A rooted address is the file's (notes/addresses-are-rooted-at-the-file-2026-12-19.md), so from an instance it named the file's `~k`: js `{"~k":"unhandled"}`, erlang `bv_grant_at_` found no owner, rust's `$get` to `:~K:1:~k` was `unhandled`.
- **Fix:** the cell's address is rendered as the instance's own, as a function value of the instance's already is (js `ownAddress`/`_own`, erlang `erlRootedFn`, rust `rustOwnFn`/`bv_own_fn`): `#<:~K:1:~k>`, and the file's own unchanged. Delivering it: erlang `bv_grant_at_` runs an owner that is the instance's own path (`bv_scope_at_`) by `bv_run_own_`; rust `bv_held_send` takes a cell under an actor in the file (`bv_rooted_owner`) to its `$get ~k` / `$set ~k` there.
- **Structure:** no rule decided per target: the address's arm is the front end's `CellAddress`; the rooting is each target's existing own-address helper, the run-time part being the instance's path.
- **Test:** both forms in `__tests__/functions/local_function_given_a_cell.test.js` (classes `K` and `J` in its script): 12 pass on js, erlang, rust and browser, shuffled. Front 6048, js 5138; js/erlang/rust on `grant|entry|cell_address|function_value` 15414.
- **Landing:** this branch and `fix-a-handler-s-local-function-granted-a-file-cell-from-a-lambda-fails` each add to that test's script and append an `it`: the second to land takes both.

### Probed (`inClass!` / `atClass!`, main | branch)

| target | main | branch |
|---|---|---|
| js | `ex: { 'inClass!': 'error' }` (both) | `re: 5, ty: 'Integer'` (both) |
| erlang | `ex: { 'inClass!': 'error' }` (both) | `re: 5, ty: 'Integer'` (both) |
| rust | `ex: { 'inClass!': 'error' }` (both) | `re: 5, ty: 'Integer'` (both) |
