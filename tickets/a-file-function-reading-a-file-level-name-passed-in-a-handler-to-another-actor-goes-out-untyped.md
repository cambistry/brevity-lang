---
created: 2026-12-19
---
# A file function reading a file-level name, passed in a handler to another actor, goes out untyped

Follow-up of `a-function-passed-to-another-file-actor-is-refused-unhandled` (accepted
2026-12-19). That branch calls a file actor's function back across the app's actors, passed in
the body or in a handler. Passed in a handler, a function reading any file-level name goes out
with `ty: null`, and the other actor refuses it, on every target:

```brevity
\ model/m.bv
use S = "/model/s"
n *Integer = 3
k = 4
gc = () -> n
gk = () -> k
@hc = () : Integer -> S.f(&gc)
@hk = () : Integer -> S.f(&gk)
```

(`model/s.bv`: `@f = (f () -> (Integer)) -> { return f() }`.) `hc`, `hk`: `ex: error`, js, erlang
and rust. js sends `#_read(…, [["#<:~gc>"], "f"], "./s", [[null]], …)`; `g = () -> 5` passed the
same gets `[["%f",{"re":["Integer"],"writes":false}]]`. The same `gc` passed in the body replies
`3`. A dropped type (every value is typed).

## Want

- `hc` replies `3`, `hk` `4`, on every target, through opre, with a test.
