---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-named-function-s-type-settles-its-writes
---
# Fix: a local named function's type, and an instance's lambda replied out, leave `writes` unsettled

Found working `the-lowered-tree-names-each-function-value-s-arm`.

Problem: in the lowered tree a local named function's `ty` leaves its writes unsettled, an anonymous
lambda's doesn't:

```brevity
two = (k Integer) -> {
  g = (x Integer) -> x + k
  return List.map([1, 2], (y Integer) -> g(y) * 2)
}
```

`g`'s `Function` node is `(Integer) ~> (Integer)` (no `writes`), the anonymous one's `(Integer) ->
(Integer)` (`writes: false`). Its wire tag is right, `writes: false` (a reply of `&h` replies
`['%f', { args: ['Integer'], re: ['Integer'], writes: false }]`), so the tag is decided elsewhere
than the tree's type. The name says it (no `!` or `.`): src/typing.js `fnType` reads `boundNames`,
which the bind's own `Function` seems not to reach.

Expect: `g`'s `Function` node is `(Integer) -> (Integer)` (`writes: false`), as the anonymous one's
is.

`__tests__/front/addresses/fn_arms.test.js` prints the `~>` today: it changes with the fix.

## From `an-instance-s-own-lambda-replied-out-is-typed-without-writes` (merged 2026-12-29)

_Fix: an instance's own lambda, replied out of the file, is typed without `writes`_

Found probing `an-inner-actor-names-the-actor-around-it-by-its-root-path` (2026-12-22); the same on
`main` (af01473c2), on js, erlang and rust.

Problem:

```brevity
Box = () -> *{
  @mine = { return () -> 9 }
  @hand = (f () -> (Integer)) -> { return f }
}
@ownOut = {
  b = Box()
  return b.mine()
}
@back = {
  b = Box()
  return b.hand(() -> 7)
}
```

- `ownOut` replies `re: '#<:~Box:1:mine:@0>', ty: ['%f', { re: ['Integer'] }]`: wrong, no `writes`.
- `back` replies `re: '#<:back:@0>', ty: ['%f', { re: ['Integer'], writes: false }]`: right.

A function value's form says whether it writes; the instance's own lambda's leaves it out.

### Expect

- `ownOut`'s `ty` is `['%f', { re: ['Integer'], writes: false }]`, as `back`'s is. Runtime test,
  every target.

## Merged from

- `an-instance-s-own-lambda-replied-out-is-typed-without-writes`

Each holds its own history. Title before the merge: _Fix: a local named function's type leaves its writes unsettled_.

## Done (2026-12-30)

On `t/every-name-and-call-has-its-type-the-rest` (315fc7d35).

1. **A local named function's type settles its writes by its name**, as a declared one's does: the
   typer registers the bind's name for its `Function` (`boundNames`, src/typing.js, the body's
   `Assign`) before it types it. `two`'s `g` is `(Integer) -> (Integer)`, `writes: false`.
2. **A lambda's writes are found before typing**, so every type the typer builds of it has them.
   They were settled after (effects' `lambdaClaim`, src/effects.js, run once typing was done), so a
   type built from the lambda's first, the replying handler's reply type and through it `@mine`'s
   signature and profile, kept it unsettled: `ownOut` replied `['%f', { re: ['Integer'] }]`.
   Effects is walked once before typing for its claims alone (`claimsOnly`: no warnings), each
   claim kept (`claims`) and read by `fnType`; it runs again in its place, refusing and warning
   as before. The early walk's refusals are left to that run (an empty `catch`): a walk it stops
   leaves the lambdas after it unsettled before typing, as all were, settled afterwards as before.
3. Tests: `__tests__/functions/function_value_writes.test.js` (`ownOut`, `back`, a local named
   function replied), every target; `front`: `fn_arms` prints `->` for the four local functions it
   printed `~>`; `body_value`'s three lambda types gain `writes: false`, and its refusal names the
   lambda `() -> ()`.

### Probed

| Shape | before (`main` 748ed2e87) | with it, js / erlang / rust / browser |
|---|---|---|
| `two`'s `g`, its tree type | `(Integer) ~> (Integer)` | `(Integer) -> (Integer)` |
| `ownOut` | `ty: ['%f', { re: ['Integer'] }]` | `['%f', { re: ['Integer'], writes: false }]` |
| `back` | `writes: false` | the same |
| `local(2)` (`return &g`) | | `re: '#<:local:g:1>'`, `writes: false` |
| front 5994, js 5106, functions/closures/lambda/cam/types tests 8285 off js | | pass |
