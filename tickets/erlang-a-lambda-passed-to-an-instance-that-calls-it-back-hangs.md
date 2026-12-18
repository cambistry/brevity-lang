---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-lambda-passed-to-an-instance-that-calls-it-back-hangs
---
# Erlang: a lambda passed to an instance that calls it back hangs

Found reviewing `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09), on its branch
(462e438c).

```brevity
K = *{
  @base = { return 100 }
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
@callback = { return k.f(() -> k.base()) }
```

Js and rust reply `100`. Erlang never replies: `k`'s `@f` calls the lambda up at the file actor
(`bv_up_send_`) and waits in a `receive` for its reply; the lambda calls `k.base()`, which `k`,
blocked in that `receive`, never handles. On `main` the shape replies `ex: error` (the lambda's
address wasn't translated at all).

Want: `100` on every target. While an instance waits on a call it sent up, a call to it is
answered, as the file actor answers an instance's call while waiting on it.

Done when: the shape replies `100` on every target, with a runtime test.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a lambda passed to an instance that calls it back`

## Done

On `t/erlang-a-lambda-passed-to-an-instance-that-calls-it-back-hangs`.

- Erlang: an instance calling a function value up at the actor holding it (`bv_up_send_`) waits
  in `bv_up_await_`, which answers a call made to the instance meanwhile (`bv_dispatch`, run by
  the instance's own dispatch, `bv_run_dispatch_<class>`, which each instance registers at start
  as it does its wire handler), restoring its caller and scope after; then it waits on. As the
  holder answers an instance's calls while it waits on that instance (`bv_outer_op` in its waits).
- Test on every target, `functions/lambda_value.test.js` ("calling back into the instance that
  calls it"): `k.f(() -> k.base())` replies `100`; passed on to the instance's own instance,
  `k.down(() -> k.base() + 1)`, `101`. Erlang's classes and functions tests green (2386); the full
  js project too.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `k.f(() -> k.base())` (ticket) | `100` / hangs / `100` | `100`, all |
| `k.down(() -> k.base() + 1)`, the lambda passed to `k`'s own `j` | not run | `101`, all |
