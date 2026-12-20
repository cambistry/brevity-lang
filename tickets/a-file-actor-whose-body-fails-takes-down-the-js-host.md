---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-file-actor-whose-body-fails-takes-down-the-js-host
---
# A file actor whose body fails takes down the js host

Found probing `a-function-passed-to-another-file-actor-is-refused-unhandled`, on `main` and that
branch alike:

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
```

```brevity
\ model/b.bv
use S = "/model/s"

r Integer = S.f(() -> 5)
@r = () -> r
```

```brevity
\ __main__.bv
use B = "/model/b"

@go = () : Integer -> B.r
```

`s` refuses the call (`ex: { f: "unhandled" }`, bug
`a-lambda-passed-to-another-actor-is-refused-by-a-reading-param`), so `b`'s body fails. On js,
`exist`'s `ready` (opre/host.mjs) rejects with nothing to catch it, and node exits on the
unhandled rejection: every app on the host stops, not only `b`. On erlang and rust, `go` is never
answered: `b`'s process dies, and the call waiting on it hangs.

Want: a failed body is `b`'s alone. The request that brought `b` into existence, and each one
held for its body, are answered `ex` (which code is the design question: the op's `error`, as a
handler's failure is, or one naming the body), on every target, and the host goes on. Whether
`b` then exists (a later message makes it again, or is refused) is part of the same question.

Test (opre, every target): the app above, `go` answered `ex`, and a second app on the same host
still answering.

## Decision

2026-12-19, with the user: each request waiting on the failed body (the one that brought it into
existence and each held for it) is answered the op's `error`, `ex: { <op>: "error" }`, as a
handler's failure is, on every target, and the host goes on. Whether the actor exists afterwards
is a follow-up.

## Done

The host (opre/host.mjs) answers for a file actor whose body failed. Each request to it is
answered `ex: { <op>: "error" }`, to its sender: one held while the body ran, and one sent after.
The host goes on, and the failure is kept as a fault.
- js: the body's rejection is caught in `exist` (no unhandled rejection).
- erlang and rust (opre/erlang.mjs, opre/rust.mjs): a process ending before its body is `ready`
  fails `create`. One ending once running (a body that first waited on a reply, then failed)
  calls the binding's `exited`, and the host answers each request it delivered and saw no reply
  to (`held`; a quiet request, `f.`, is never held).
- An app's root body failing still fails `start`: nothing else waits on it.

Test: `__tests__/opre/body_fails/` (opre, js, erlang and rust). Three cases: a body failing on a
reply it waited for (`/model/b` reading `/model/s`'s failing handler), with two requests held for
it and a call through it from the root; a body failing before it waits (`/model/c`, `10 / z`);
and a second app on the host still answering.

The ticket's shape used `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` to make
the body fail. The test fails it with `10 / 0` instead, so it doesn't depend on that bug.

Follow-up: `whether-a-file-actor-whose-body-failed-exists-afterwards` (To Do), the decision's open
half.

### Probed

| Shape | main | branch |
|---|---|---|
| a body failing on a reply it waited for; two requests held for it | js: an unhandled rejection (`{ f: "error" }`); erlang, rust: unanswered (run before the fix) | `ex: { r: "error" }` each (js, erlang, rust) |
| a call through it from the root (`B.r`) | js, erlang, rust: unanswered (run before the fix) | `ex: { go: "error" }` (all three) |
| a body failing before it waits (`10 / z`) | not probed | `ex: { r: "error" }` (all three) |
| another app on the same host | js: gone with the host (the ticket's account, not run) | answers (all three) |
| the opre project; the board's tests | green | green (19 suites, 208 tests; 25 suites, 303 tests) |

Not probed: a request arriving while the failed process is still exiting, and an `.mjs` actor
whose `create` throws (it takes the js path).
