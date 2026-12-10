---
created: 2026-12-09
---
# Rust: a lambda's own rest param doesn't build

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09, its
post-merge review). Broken there before it, too.

```
@ownRest = {
  w = (...a) -> a[1]
  return w(1, "b")
}
```

js and erlang reply `['b']`. Rust doesn't build: `no field 'positional' on type 'BigInt'`.
`genRustLambdaArms` (src/codegen/rust/handlers.js) binds each param by position, a rest param as
one positional value read as an Integer, where a handler's and a private function's rest param
take the args whole (`genRustDestructureParams`, `genRustFnMethod`). A test on every target, as
`functions/reply_untyped_names.test.js` has for a handler's and a private function's.
