---
created: 2026-12-18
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
