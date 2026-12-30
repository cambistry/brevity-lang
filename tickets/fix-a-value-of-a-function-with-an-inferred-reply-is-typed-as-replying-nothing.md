---
created: 2026-12-30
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
