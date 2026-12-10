---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-s-own-rest-param-doesn-t-build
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

## Done

On `t/rust-a-lambda-s-own-rest-param-doesn-t-build`.

- Rust (`genRustLambdaArms`): a lambda's rest param is the args whole, `BvObject::args(payload,
  None, true)` (its last map its named ones, as a handler's rest takes them), typed `Tuple`; it was
  read as one positional value. A reply's call of a lambda with a rest param isn't inlined by
  position (`inlineLocalCall`); it's called through its value. A call through a function value
  carries its named args, the last value a map of them (they were dropped).
- Erlang (`genParamDestructure`): a lambda's rest param took a named arg as a positional one (`a["k"]`
  was `null`): a rest takes named ones too, as on js.
- Tests on every target, `core_types/structure.test.js` ("a lambda's rest param"): by place,
  braced, by name.
- Filed (To Do): `rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped` (the
  inlined path binds a lambda's params by position, named ones dropped).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `w = (...a) -> a[1]`, braced `a[0]` | rust / js, erlang | doesn't build / replies | replies |
| `w = (...a) -> a["k"]` given `k: "n"` | rust / erlang / js | doesn't build / `null` / replies | replies |
| a function value called with a named arg (`f(1, k: 2)`, the function inlined) | rust | `ex: error` | the same (filed) |
