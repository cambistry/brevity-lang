---
created: 2026-12-29
---
# Fix: a body's cell written by a function it passes fails in two places

Problem:

```brevity
fire! = (f () => ()) -> { f() }
K = () -> *{
  @go! = {
    m *Integer = 0
    fire!(() -> { m <- 7 })
    return m
  }
}
kk = K()
@inClass! = { return kk.go!() }
@byRef! = {
  m *Integer = 0
  f! = { m <- 1 }
  fire!(&f!)
  return m
}
```

| | js | erlang | rust |
|---|---|---|---|
| `inClass!` | refused, "a body ending on 'm' reached js codegen with no tail" | refused, "lambda '_lambda_0' ending on a set of 'm' reached erlang codegen with no tail" | `7`, right |
| `byRef!` | `1`, right | error | `1`, right |

## Expect

1. **`inClass!` replies `7` on every target:** the front end gives the lambda's body its tail in a class's
   handler as in a file's.
2. **`byRef!` replies `1` on erlang.** The handler passes an Erlang `fun` in a `{bv_arg, …}` to
   `self_send(<<"~fire!">>…)`, which fails as it runs. With `g! = () -> { m <- 1 }` and with `g.` the same.

Tests: each in `__tests__/functions/body_cell_written_by_a_passed_function.test.js`, every target.

## Merged from

- `a-class-s-handler-cell-written-by-a-lambda-it-passes-is-tested`
- `a-body-s-cell-written-by-a-local-function-passed-by-reference-is-tested`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
