---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-lambda-held-in-a-cell-called-errors
---
# js: a lambda held in a cell, called, errors

```brevity
c *(Integer) -> (Text) = (n Integer) -> "a"
@fileLambda = (n Integer) -> c(n)
@bodyLambda = (n Integer) -> {
  d *(Integer) -> (Text) = (m Integer) -> "b"
  return d(n)
}
```

| Op | js | erlang | rust |
|---|---|---|---|
| `fileLambda: 0` | `ex: { fileLambda: 'error' }` | `a` (`Text`) | `a` (`Text`) |
| `bodyLambda: 0` | `ex: { bodyLambda: 'error' }` | `b` (`Text`) | `b` (`Text`) |

The same on `main` (99522e26) for js; erlang and rust there don't build (fixed by
`overloads-are-tuples-b-the-semantics`). The file's cell gets the bare address `this.#b_c =
"#<:@0>"`, with no arm behind it; a group held in a cell gets a callable `_bvFn(…, "#<:@0>", …)`
and answers. `&g` of a named function held in a cell answers on all three.

Want: both answer on every target, with a runtime test.

## Done

On `t/js-a-lambda-held-in-a-cell-called-errors`.

- js: a call through a cell (`c(n)`, the callee a `RefRead`) took the closure path, calling the
  address it holds as a JS function. It takes the path a local holding a function value takes
  (src/codegen/javascript/expressions.js): an address is sent to (`#selfSend`), a JS closure
  called.
- rust: a cell bound to a lambda in a body stored the lambda's body as its value (`refs.insert("d",
  bv_val("b"))`), a lambda as an expression being its body there; on `main` a body cell's lambda
  didn't build. A cell's lambda is its address (`rustLambdaWireRef`, as an arg's is), both cell
  paths (src/codegen/rust/statements.js).
- Test on every target, `functions/overload_values.test.js`: a file cell's lambda, a body cell's
  lambda reading the function's param, a lambda set into the file cell then called.
- Filed (Exterminate): `erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong` (erlang
  answers with the file cell's lambda, both `#<:@0>`; rust errors; `main` the same or worse).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| file cell `c(n)` | `ex: error` / `"a"` / `"a"` | `"a"`, all |
| body cell `d(n)` | `ex: error` / `"b"` / `"b"` (ticket); rust here `as Text: got null` | `"b"`, all |
| body cell reading the param, `(m Integer) -> m + n` | `ex: error` / `6` / doesn't build | `6`, all |
| `c <- (m Integer) -> "z"` then `c(n)` | `ex: error` / `"z"` / doesn't build | `"z"`, all |
| a class's cell, `Bx().run(n)` | `ex: error` / `"a"` / doesn't build | `"e"` / `"a"` / `ex: error` (filed) |
