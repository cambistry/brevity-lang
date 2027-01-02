---
created: 2027-01-02
branch: t/fix-rust-a-lambda-s-failed-check-reaches-its-caller-as-its-message-not-as-error
---
# Fix: rust: a lambda's failed check reaches its caller as its message, not as `error`

Found working `fix-rust-a-lambda-s-param-is-typed-as-another-function-s-param-of-its-name`
(2027-01-02). On `main` (d105e0bb2).

Problem:

```brevity
@b = (v Anything) -> {
  f = (x Anything) -> {
    n Integer = x
    return n
  }
  return f(v)
}
```

```
→ { id: '1', op: { b: 's' }, ty: 'Text', fr: 'c' }
js, erlang  ← { id: '1', ex: { b: 'error' }, to: 'c' }
rust        ← { id: '1', ex: { b: 'as Integer: got Text' }, to: 'c' }
```

rust inlines the lambda's call (`_lfcall_…`), so its check's failure is the handler's own.

Expect: `ex: { b: 'error' }` on rust, as on js and erlang: a failure in a function called within the
actor reaches its caller as `error` (notes/session-2026-11-01-as-renders-or-fails.md, Failure).

Tests: a runtime test, every target, beside the lambda cases of `__tests__/types/held_actor_as.test.js`.

## Done

Commit 928aed0fc on `t/fix-rust-a-lambda-s-failed-check-reaches-its-caller-as-its-message-not-as-error`.

- **Cause:** src/codegen/rust/statements.js `handleTypedBind_FunctionCallExpr` inlines a local function's call into its caller's bind, as a block. A failed `as` in it panicked with its `bv_as:` message in the handler's own code, so `bv_panic_ex` replied the message. A call not inlined goes through `bv_call_self`, which turns any failure into `ex_response`, i.e. `error`.
- **Fix:** the inlined bind (every shape of it, the one `let` the branch pushes) is wrapped in `bv_call_self(|| …)`. A named local function is inlined the same way, and is covered too.
- **Test:** `__tests__/types/called_check_fails.test.js` (a file of its own: `held_actor_as.test.js` is on two branches in Review): `@viaLambda` and `@viaNamed` fail as `error`; `@own`, the handler's own check, keeps `as Integer: got Text`; `@viaLambda(4)` → 4.

### Probed

| Case | js | erlang | rust (main) | rust (branch) | browser |
|---|---|---|---|---|---|
| ticket's `b("s")` | error | error | as Integer: got Text | error | (test) |
| `b(4)` | (test) | (test) | (test) | 4 | (test) |
| `viaLambda`, `viaNamed`, `own` on "s"; `viaLambda(4)` | error, error, message, 4 | same | not probed | same | (test) |
| `called_check_fails`, 4 targets; the rust project | 4, 5137 passed, shuffled | | | | |
