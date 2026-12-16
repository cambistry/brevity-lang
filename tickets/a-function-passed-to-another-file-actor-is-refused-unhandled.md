---
created: 2026-12-16
---
# A function passed to another file actor is refused `unhandled`

Found reviewing `erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails`, on
js and erlang, on `main` and that branch alike (rust not run):

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"

g = () -> 5
r Integer = S.f(&g)

@r = () -> r
```

```brevity
\ __main__.bv
use M = "/model/m"

@go = () : Integer -> M.r
```

`/model/s` answers `m`'s call with `ex: { f: "unhandled" }`: the function value doesn't match
`f`'s param. Wants `r` = 5. The closest ticket,
`a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`, is an instance's,
not a file actor's.

It is also the case that tests the body's holding: `s` calls `g` back while `m`'s body waits on
the reply. Requests to `m` are held until its body has run (the host's contract), so the callback
may deadlock once the call is accepted; that's a design question to raise then.

## Work

- The function value accepted by a file actor's function param, and called back, on every target.
- Test (opre, js, erlang and rust): the app above, `go` replying 5, the call made in a body and in
  a handler.
