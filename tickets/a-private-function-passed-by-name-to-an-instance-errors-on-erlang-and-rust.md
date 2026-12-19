---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust
---
# A private function passed by name to an instance errors on erlang and rust

Found reviewing `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09); on `main`
(0a644a70) and that branch (462e438c) alike.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
helper = () : Integer -> { return 14 }
@byFnName = { return k.f(&helper) }
```

Js replies `14`. Erlang and rust reply `ex: { byFnName: 'error' }`. A local lambda by name
(`g = () -> 5`, `k.f(&g)`) replies on every target on the branch: only a file-level function
fails. Its address is presumably not one the instance's call translates (`bv_fn_down_`,
`bv_fn_down`: a lambda's arm), so it reaches the instance as `#<:helper>`.

Done when: the shape replies `14` on every target, with a runtime test; also from a class's
function passing its own private function.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a private function passed by name to an instance`

## Done

On `t/a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`, from `main` e3078268 (`rust-a-function-in-a-list-of-mixed-types-is-tagged-text` landed).

- **Erlang and rust:** a private function's address (`#<:~helper>`) went down to an instance as it
  is, which the instance reads as its own. Each actor's private functions are rows of the lambda
  table (`ownFnArms`, src/codegen/send_scopes.js; `bv_lambda_arm_`, `bv_lambda_arm`), so on the
  way down one is written as the instance sees it (`#<..:~helper>`), as a lambda is, and its call
  comes back up to us.
- **The overload kept by the instance (js too):** `&g` of an overload is a function value of ours
  (`_bvFn`, a call of `~__clauses0`), which went down as it was: called later through the term
  field the instance kept it in, its address was ours, and the instance read it as its own
  (`(x) -> 0`), or sent to the closure's text. On the way down its address is written as the
  instance sees it (`#_downArgs`, src/codegen/javascript/classes.js), and a send to a function
  value goes to its address (`#send`, `_bv_sel`).
- Tests, `functions/lambda_value.test.js`, "a private function by name; an overload kept by the
  instance and called later, and one capturing a name of ours": every target.
- **From a class's function passing its own private function** (the ticket's "also"): filed,
  `a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors` (top of To Do). `k` is the file's instance, not the class's: a class's lambda given to it
  fails the same, on every target, js included.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `k.f(&helper)` (ticket) | `14` / error / error | `14`, all |
| `kept!` the overload, `later(7)` | error / sent bare / sent bare | `6`, all |
| `keptWith!(3)`, a closure overload, `later(7)` | error / error / error | `4`, all |
| a class's `own`, `k.f(&own)` | `15` / error / error | the same: `a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors` |
| a class's lambda, `k.f(&g)` | error, all | the same: `a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors` |
