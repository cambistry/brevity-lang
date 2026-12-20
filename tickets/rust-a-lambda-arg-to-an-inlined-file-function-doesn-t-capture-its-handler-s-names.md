---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names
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

## Done

The call wasn't inlined: `deep` is a self-send. Its args were built in
`src/codegen/rust/expressions.js` (an own call's positional args), and a lambda among them was
registered by hand: its address (`~_lambda_0`), with no captures and nothing stored. It now
goes through `rustLambdaWireRef`, as a lambda written as a value elsewhere does. That path stores
what the lambda captures, and its arm loads it, at its root address (`#<:deepFile:@0>`). Named
args already took that path.

- Test: `functions/local_function_param.test.js`, `@handlerNames`: a lambda reading the
  handler's `n`, given to the file's function. Passed on by a local function (the ticket's
  `deep`), called (`p(k + 1)`) and passed straight on (`keep`): `[4, true, 4]` on js, erlang,
  rust and browser.

### Probed

| shape (`(x Integer) -> x > n`, `n` the handler's param) | `main` js / erlang | `main` rust | branch rust |
|---|---|---|---|
| `deep(…, n)`, passed on by a local function (the ticket's) | `4` | doesn't build: E0425 `n`, no capture loaded | `4` |
| `called(…, n)`, `p(k + 1)` | `true` | no capture loaded | `true` |
| `keep(…, n)`, passed straight on | `4` | no capture loaded | `4` |
| `namedP(n, p: …)`, a named arg | not run | not run | `true` (js, erlang the same) |
| in a lambda, `f = () -> called(…)` | not run | not run | `true` (js, erlang the same) |
| bound typed, `v Boolean = called(…)` | not run | not run | `true` (js, erlang the same) |
| guarded, `if n > 0 { return called(…) }` | not run | not run | `true` (js, erlang the same) |
| in a class's function, `C(n)`'s `called(…)` | not run | not run | `true`; js and erlang `ex: error`, with or without a capture (the branch changes neither) |

The `main` rust rows for `called` and `keep` were checked in the generated code: the arm reads
`n` and loads none. The test script built on `main` fails on E0425. The class row's js and
erlang failure isn't a capture's, and this branch doesn't touch it: it is filed as
`a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang`
(Exterminate). The rust project is green (389 suites).
