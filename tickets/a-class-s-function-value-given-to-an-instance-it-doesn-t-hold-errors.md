---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-s-function-value-given-to-an-instance-it-doesn-t-hold-errors
---
# A class's function value given to an instance it doesn't hold errors

Found working `a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`
(2026-12-18). On `main` e3078268.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
Bx = *() -> {
  own = () : Integer -> { return 15 }
  @pass = { return k.f(&own) }
  @passLambda = {
    g = () -> 15
    return k.f(&g)
  }
}
bx = Bx()
@fromClass = { return bx.pass() }
@fromClassLambda = { return bx.passLambda() }
```

| | js | erlang | rust |
|---|---|---|---|
| `fromClass`, its own private function | `15` | `ex: error` | `ex: error` |
| `fromClassLambda`, a lambda it made | `ex: error` | `ex: error` | `ex: error` |

`k` is the file's, not `Bx`'s: a function value of `Bx` written for an instance `Bx` holds
(`#<..:…>`, one level up) names the wrong actor here. The address it goes with needs to name
`Bx`'s instance from where `k` is (notes/lambda-address-from-an-instance-2026-12-09.md).

Want: `15` for both, every target; a test beside `functions/lambda_value.test.js`'s "a lambda passed
to an instance".

## Done

The ticket's `Bx = *() -> {` is written `Bx = () -> *{` (and `K` likewise) on `main` today.

- On `main` (165220cf9) erlang and rust already reply `15` for both; js failed as the ticket says.
- js (`src/codegen/javascript/classes.js`): `#_down` / `#_downArgs` take the receiver. To an actor
  whose enclosing actor isn't us (`k`, the file's), a function value of ours goes at our root path
  (`#<:~Bx:1:passLambda:g>`, `_rootPath`), which `_callRooted` already delivers through the file;
  to our own instance, as before (`#<..:…>`).
- Test `__tests__/functions/function_value_to_an_instance_not_held.test.js`, every target.

### Probed

js, erlang and rust run, `main` (origin/main 165220cf9) beside the branch: each row is a step of
the test.

| shape, `bx = Bx(3)` giving `k` (the file's) | main js | main erlang / rust | branch js / erlang / rust |
|---|---|---|---|
| its own private function `&own` (the ticket's) | `15` | `15` | `15` |
| a local named function `&g` (the ticket's) | `ex: error` | `15` | `15` |
| an inline lambda, capturing `n` | `ex: error` | right | right |
| a lambda with an arg, capturing | `ex: error` | right | right |
| `k`'s untyped bind of its call | `ex: error` | right | right |
| given by name (`by:`) | `ex: error` | right | right |
| from a guard (`if n > 0 { return … }`) | `ex: error` | right | right |
| through a private function's param (`via(k)`) | `ex: error` | right | right |
| into a typed bind (`v Integer = k.f(…)`) | `ex: error` | right | right |
| to its own instance (`m = K()`) | `5` | `5` | `5` |
| from a singleton (`S = *{ … }`) | `ex: error` | `41` | `41` |
| the file's lambda, relayed by `bx` to `k` | `9` | erlang `ex: error`, rust `9` | same as main |

The last row is filed as `erlang-a-function-value-from-further-up-relayed-to-an-actor-not-held-errors`
(Exterminate). Not probed: a function value kept in a cell of `k` and called later.
