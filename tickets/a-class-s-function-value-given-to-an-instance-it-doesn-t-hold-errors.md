---
created: 2026-12-18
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
