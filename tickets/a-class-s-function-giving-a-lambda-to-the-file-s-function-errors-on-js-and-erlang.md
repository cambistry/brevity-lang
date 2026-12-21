---
created: 2026-12-20
blocked: paused
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang
---
# A class's function giving a lambda to the file's function errors on js and erlang

Found working `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names`
(2026-12-20), on `main` (165220cf9); that branch changes only rust.

```brevity
called = (p (Integer) -> (Boolean), k Integer) -> p(k + 1)
C = (n Integer) -> *{
  @noCap = { called((x Integer) -> x > 2, n) }
  @cap = { called((x Integer) -> x > n, n) }
}
@noCap = (n Integer) -> {
  c = C(n)
  return c.noCap()
}
```

Problem: `{ noCap: 3 }` and `{ cap: 3 }` (through `c.cap()`) reply `ex: error` on js and erlang,
whether the lambda captures or not. Rust errors on `main` too, for the positional shapes: its own
call's args pass a lambda by a bare name (`~_lambda_0`). That's fixed by
`rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names` (in Review),
with which the class case replies `true` on rust. The class's own lambda, called in place
(`g = (x Integer) -> x > n`, then `g(n + 1)`), replies `true` on every target.

Expected: `true` on every target, with a runtime test.

## Blocked

Waits on `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names`
landing: its rust change is this ticket's rust half. With that change applied here (uncommitted,
one run) rust replies `true`, `true`, `4`, `true` to the four shapes. Without it, it errors on
the three positional ones.

Done (committed on `t/a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang` as WIP):
- js (`src/codegen/javascript/expressions.js`, an outer call's args): a lambda goes as its
  address at the class's root path (`this._fromChild(this, …)`), positional or named. Before, it
  went as a local dispatch key (`~_lambda_0`) the file actor doesn't have.
- erlang: the outer call's lambdas go wired (`lambdasLeave` in `genActorFnCallExprBody`), rooted
  by `bv_from_`. `outer_self_send` waits by `bv_up_await_`, which answers a call back into
  the class meanwhile, and that wait now also answers a call by root path (`bv_fn_rooted`).
  Before, the class deadlocked waiting on the file actor's reply.
- Test: `classes/lambda_to_outer_function.test.js`, with no capture, with one, passed on to
  `List.filter`, and named: green on js, erlang and browser. Rust waits on the fix above.

Next: once that ticket lands, rebase onto `main`. Then run the test on every target, the js and
erlang projects (`bv_up_await_` serves other waits too), probe `main` vs the branch (handler-level
controls, a class two levels deep), write Done with its `### Probed` table, and ready it.
