---
created: 2026-12-18
---
# A lambda passed to another actor is refused by a reading param

Found probing `a-function-passed-to-another-file-actor-is-refused-unhandled`, on `main` and that
branch alike:

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"

@h = () : Integer -> S.f(() -> 5)
r Integer = S.f(() -> 5)
@r = () -> r
```

`s` answers `ex: { f: "unhandled" }`: the lambda goes out tagged `["%f", { re: ["Integer"] }]`,
with no `writes` claim (`~>`, src/type_enc.js), and `f`'s param is `->` (`writes: false`). A
named function's tag has its claim from its name's suffix (src/typing.js, "A named one says
whether it writes"); a lambda's has none, so no reading param takes one from another actor.
`&g` for `g = () -> 5` replies 5 on every target (that ticket's branch).

Want: a lambda's tag says whether it writes, as a named function's does, so `h` and `r` reply 5
on js, erlang and rust. Whether that's read from its body's effects (src/effects.js) or from
its arrow is the design question here.

Test (opre, every target): the app above, from a handler and from the body.

## Note from review (2026-12-19, `a-function-passed-to-another-file-actor-is-refused-unhandled`)

A lambda local fails the same: `h = () -> 8`, `S.f(&h)` in a handler is `ex: error` on every
target, its tag `["%f",{"re":["Integer"]}]` with no writes claim.

## Decision

2026-12-19, with the user: a lambda's writes claim is read from its body's effects
(src/effects.js), whatever arrow it's written with.
