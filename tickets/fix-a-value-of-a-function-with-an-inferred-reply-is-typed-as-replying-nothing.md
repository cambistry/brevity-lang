---
created: 2026-12-30
after: a-dynamic-value-is-read-by-what-it-is
---
# Fix: a value of a function with an inferred reply is typed as replying nothing

Found working `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back` (2026-12-30), on
`t/a-function-value-reaches-the-function-it-names` (08223cf3a).

Problem: a function whose reply is inferred (`h = { 5 }`) has the type `() -> (Integer)` but no
`replyTag`. A function replying a value of it (`return &h`) has the reply slot `() -> (Integer)`, but
its own type says `() -> (() -> ())`, and where the value goes out by that type, its `ty` says it
replies nothing:

```brevity
A = actor {
  h = { 5 }
  k = () : Integer -> 5
  @give = { return &h }
  @giveK = { return &k }
}
@given = { return A.give() }
own = { 6 }
@ownF = { return &own }
```

| | `replyTag` | type | wire `ty` |
|---|---|---|---|
| `h` | null | `() -> (Integer)` | |
| `A.give` | `["() -> (Integer)"]` | `() -> (() -> ())` | `@given`: `['%f', { re: [], writes: false }]` |
| `A.giveK` | `["() -> (Integer)"]` | `() -> (() -> (Integer))` | |
| `@ownF` | `["() -> (Integer)"]` | `() -> (() -> ())` | `['%f', { re: ['Integer'], writes: false }]` |

The file's own goes out right because its reply is tagged by `replyTag`. An instance's (`Box`'s
`return &f`, `f = { 8 }`) and an inner actor's go out with `re: []`. `__tests__/cam/rooted_addresses.test.js`
(`aH`) holds the wrong `re: []`.

Expect: a value of `h` is typed `() -> (Integer)` everywhere it's typed, the type of a function replying
it included. That test's `ty` becomes `['%f', { re: ['Integer'], writes: false }]`.

## Fixed on `t/a-dynamic-value-is-read-by-what-it-is`

By `rust-doesn-t-read-a-function-value-s-own-type`'s commit (858e78733, in Review): the typer types a
function's value by its clauses' replies, settled first (src/typing.js, `FnAddress`). On that branch
each type above is `() -> (Integer)`, `A.give`'s and `@ownF`'s `() -> (() -> (Integer))`, and
`@given` replies `ty: ['%f', { re: ['Integer'], writes: false }]` on every target;
`__tests__/cam/rooted_addresses.test.js` (`aH` and the rest) holds `re: ['Integer']`. It lands with
that branch.

## Waits on

`a-dynamic-value-is-read-by-what-it-is` (WIP, a parent): its branch holds the fix above. The child that made it, `rust-doesn-t-read-a-function-value-s-own-type`, is parked on design in Queued. This ticket is checked against `main` once that branch lands, and closed then if the table holds.
