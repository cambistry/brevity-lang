---
created: 2026-12-20
---
# A body's writing local function should pass by reference

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param`, which gives a local
function's tag the claim its name says (`g` reads, `g!` and `g.` write), as a named function's.

```brevity
use S = "/model/s"
c *Integer = 0
@bang! = () : Integer -> {
  g! = () -> {
    c <- 7
    return 7
  }
  return S.w!(&g!)
}
```

Today: refused at compile on every target (src/effects.js, the `FnRef` case): "'&g!' — a '!'
function declared in a body can't be passed by reference yet. Declare it at file level". A
lambda that writes passes (`S.w!(() -> { c <- 1; return 2 })` replies 2 on js, erlang and rust,
tagged `writes: true`).

Want: `&g!` and `&g.` of a body's function pass as a writing lambda does: its tag
`writes: true`, taken by a `=>` param and refused by a `->` one, in-file and to another actor.
Tests: a runtime test on every target, and an opre one to another file actor.
