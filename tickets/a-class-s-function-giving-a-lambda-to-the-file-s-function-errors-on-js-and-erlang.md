---
blocked: design
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang
---
# Fix: A class's function giving a lambda to the file's function errors on js and erlang

Found working `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names`
(2026-12-20), on `main` (165220cf9); that branch changes only rust.

Problem:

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

`{ noCap: 3 }` and `{ cap: 3 }` (through `c.cap()`) reply `ex: error` on js and erlang, whether the
lambda captures or not. Rust errors on `main` too, for the positional shapes: its own call's args
pass a lambda by a bare name (`~_lambda_0`). That's fixed by
`rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names` (in Review),
with which the class case replies `true` on rust. The class's own lambda, called in place (`g = (x
Integer) -> x > n`, then `g(n + 1)`), replies `true` on every target.

Expect: `true` on every target, with a runtime test.

## Done

- js (`src/codegen/javascript/expressions.js`, an outer call's args): a lambda goes as its
  address at the class's root path (`this._fromChild(this, …)`), positional or named, and so does
  a local function of the class passed by reference (`&g`). Before, a lambda went as a local
  dispatch key (`~_lambda_0`) and a local function as `#<:byRef:g>`; the file actor has neither.
- erlang: the outer call's lambdas go wired (`lambdasLeave` in `genActorFnCallExprBody`), rooted
  by `bv_from_`. `outer_self_send` waits by `bv_up_await_`, which answers a call back into the
  class meanwhile, and that wait also answers a call by root path (`bv_fn_rooted`). Before, the
  class deadlocked waiting on the file actor's reply.
- rust: `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names` (landed).
- Test: `classes/lambda_to_outer_function.test.js`: no capture, a capture, passed on to
  `List.filter`, named, and a local function by reference, positional and named. Green on js,
  erlang, rust and browser.

### Probed

Run on `main` (af01473c2) and the branch, `(n Integer)` given 3, each expecting `true`.

| shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| a handler's lambda to the file's function (control) | true | true | true | true | true | true |
| a class's private function by reference (`&priv`) | true | true | timeout | true | true | true |
| a class's local function by reference, named (`p: &g`) | ex | true | timeout | true | true | true |
| a class's local function by reference, positional | ex | true | timeout | true | true | true |
| an instance's instance's lambda (two levels deep) | ex | true | ex | true | true | true |
| bound to a typed name (`v Boolean = called(…)`) | ex | true | ex | true | true | true |
| in a guard (`if b { return called(…) }`) | ex | true | ex | true | true | true |

Not probed: a lambda handed from a class to a function of another file (`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`).

## Blocked

2026-12-22, at the bulk landing (the user): waits on the coming restructure. Accepted, but not
landed: its branch and `a-class-s-writing-lambda-given-to-the-file-s-function-errors` each add their own mechanism for the same call (a class's function value
reaching the file's actor, or an actor under it), and the root-path rule (`an-inner-actor-names-the-actor-around-it-by-its-root-path`, landing now)
replaces the routing they build on (`_fromChild`, which A's js calls, is deleted there; erlang `bv_up_await_` beside B's `bv_outer_await_`). Rebuilt on that rule after the restructure, with one
mechanism for every target's call back into a class; its tests are what the rebuilt code passes.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Every shape of its table replies `true` on js, erlang and rust, by the root-path rule. Tests: `__tests__/classes/lambda_to_outer_function.test.js`. This ticket's own branch was not landed.
