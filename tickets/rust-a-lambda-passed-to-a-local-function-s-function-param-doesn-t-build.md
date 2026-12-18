---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-passed-to-a-local-function-s-function-param-doesn-t-build
---
# rust: a lambda passed to a local function's function param doesn't build

```brevity
@lambdaArg = (k Integer) -> {
  g = (h (Integer) -> (Integer), n Integer) -> h(n)
  return g((x Integer) -> x + 100, k)
}
```

js and erlang reply 104 for `lambdaArg(4)`; rust fails to build: `error[E0425]: cannot find value
'h' in this scope`. Found probing `overloads-are-tuples-a-the-paren-syntax`; `main` does the same.

## Done

- Rust inlines a call of a local function, binding each arg to its param; a function arg (a
  lambda, `&f`) was only recorded, so calls of it in the body's binds were inlined, and a read
  anywhere else (a call in the local's value, `-> h(n)`) named a param never bound. It's bound to
  its value too (src/codegen/rust/statements.js `handleTypedAssign_FunctionCallExpr`): a lambda's
  address, what it captures stored first (`rustLambdaWireRef`), or the function's value.
- Test: `__tests__/functions/local_function_param.test.js`, every target: a lambda and `&f` given
  to a local function that calls its param in its value; a capturing lambda called in a bind.

### Probed

js, erlang and rust, `main` (2bfac507) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `g = (h …, n) -> h(n)`, `g((x Integer) -> x + 100, k)` | js, erlang `104`; rust no build (`h` unbound) | `104`, all three |
| the same, `g(&f, k)` | js, erlang `12`; rust no build | `12`, all three |
| `h` called in a bind of `g`'s body, a lambda capturing `k` | js, erlang `16`; rust no build (the same script) | `16`, all three |
| rust `functions/` | pass | pass (1227) |
