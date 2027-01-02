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
