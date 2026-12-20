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

## Blocked

Waits on `a-function-passed-to-another-file-actor-is-refused-unhandled` landing (Accepted, not on
`main`). With this branch, `s` takes the lambda (its tag `["%f",{"re":["Integer"],"writes":false}]`),
but its call back fails (`ex: { f: "error" }`, nothing sent): `#<:@0>` reaches `s` as its own
address, not `m`'s. Passing a function value to another file is that ticket's fix.

Done (`t/<slug>`, WIP commit):
- src/typing.js: a local function's tag claims what its name says (`g` reads, `g!` writes), as a
  named function's does; effects holds the name to the body. `lambdaClaim` gives an anonymous
  one's.
- src/effects.js: walking an anonymous function settles its claim from its body (a write in it
  makes it `writes: true`), its expression body (`() -> 5`) included; and a file's body is walked
  (writes allowed, its own setup) so its lambdas get theirs.
- `__tests__/functions/lambda_writes_claim.test.js`: the tag going out for a body's lambda, a
  handler's, a local function by `&g`, and one that writes (`writes: true`). Green on js, erlang,
  rust and browser; the js project green (380 suites).
- `__tests__/opre/lambda_to_reading_param/`: the ticket's app, every target; fails until the
  parent lands (the host's body failure hangs it too, fixed by
  `a-file-actor-whose-body-fails-takes-down-the-js-host`, in Review).

Next: once it lands, rebase onto `main`, run the opre test on every target, the full suite,
self-review, ready.
