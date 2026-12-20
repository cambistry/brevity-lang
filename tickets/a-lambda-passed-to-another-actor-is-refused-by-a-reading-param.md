---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-passed-to-another-actor-is-refused-by-a-reading-param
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

## Done

- src/typing.js, src/effects.js: an anonymous function's tag claims what its body does
  (`writes: true` for a write in it, `false` otherwise), settled as effects walks it
  (`lambdaClaim`); a file's body is walked too, its own writes allowed, so its lambdas have theirs.
  A local function's tag claims what its name says (`g` reads, `g!` writes), as a named
  function's; effects holds the name to the body.
- js (src/codegen/javascript/classes.js): a local function's value leaving the file isn't taken
  for one of the file's functions (`#_fnOut`): its call back is answered by its arm at its
  address, as a lambda's is. It was `unhandled` (op `g` with no `to`).
- rust (src/codegen/rust/program.js): a lambda written as a value in a body line other than a
  cell's (`r Integer = S.f(() -> 6)`) is registered before the dispatch, so it has an arm while
  the body runs. It was `unhandled` at `:@0`.
- Tests: `__tests__/functions/lambda_writes_claim.test.js` (the tag going out: the body's
  lambda, a handler's, `&g`, one that writes), green on js, erlang, rust and browser;
  `__tests__/opre/lambda_to_reading_param/` (the ticket's app, `h`, `&g`, the body's `r`, through
  the root), green on every target. The opre project green (22 suites); the js project green
  (388).

### Probed

Through opre (`s`: `f (f () -> (Integer))`, `w! (f () => (Integer))`), on js, erlang and rust. On
`main` every row below to `f` is `ex: { f: "unhandled" }` at `s` (no claim on the tag).

| shape | branch, js / erlang / rust |
|---|---|
| a handler's lambda (`S.f(() -> 5)`) | 5 |
| a local function, `&g` | 8 |
| the body's lambda, reading a body name (`S.f(() -> seed + 1)`) | 4 |
| a lambda capturing a handler's param (`n * 2`, `n = 4`) | 8 |
| a lambda that writes, to `f` (reading) | compile error at `m`: "'f' takes a read-only function here, but this one writes" (as on `main`) |
| a lambda that writes, to `w!` | 2 |
| `&g!`, a body's writing local function | refused at compile, "can't be passed by reference yet", as on `main`: filed `a-body-s-writing-local-function-passed-by-reference` |
| a lambda in a class's function (`kk.k()`) | js 2, erlang error, rust 1: the lambda goes out unrooted (`#<:k:@0>`), on `main` too: filed `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted` |

Not probed: a lambda in a guard's branch, the deferred (`-->`) path.

## Decision from review (2026-12-20)

The user confirms: an anonymous function whose body is one expression is walked for writes as a
braced one is, its writes its definer's. `@exprMap = (xs List[Integer]) -> List.map(xs) (x
Integer) -> bump!(x)`, which `main` compiles, is refused: it must be named `@exprMap!`.

Follow-ups, filed in Exterminate: `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`,
`a-cell-of-a-writing-function-type-takes-no-lambda`.
