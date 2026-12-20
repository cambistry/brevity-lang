---
created: 2026-12-20
---
# A class's writing lambda given to the file's function errors

Found probing `a-body-s-writing-local-function-passed-by-reference` (2026-12-20). On `main`
(165220cf9), js, erlang and rust:

```brevity
run! = (f () => (Integer)) : Integer -> { return f() }
K = () -> *{
  k *Integer = 0
  @lam! = () : Integer -> run!(() -> {
    k <- 7
    return 8
  })
  @k = { return k }
}
kk = K()
@lamClass! = { return kk.lam!() }
@kv = { return kk.k() }
```

`lamClass!` replies `ex: { "lamClass!": "error" }`. The same with a local function of the class's
handler (`g! = () -> { k <- 5; return 6 }`, `run!(&g!)`), on that ticket's branch: js
`ex: error`, erlang no reply (the harness times out at 60 s), rust right (`6`, then `kv` `5`).

Want: `lamClass!` replies `8`, then `kv` `7`, and the local function's `6` then `5`, on every
target, a test beside `__tests__/functions/local_writing_fn_by_reference.test.js`.
