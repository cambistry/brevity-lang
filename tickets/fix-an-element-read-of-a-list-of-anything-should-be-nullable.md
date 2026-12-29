---
created: 2026-12-26
---
# Fix: an element read of a `List[Anything]` should be nullable

Follow-up of `anything-excludes-null-and-anything-admits-it` (its review, 2026-12-26).
notes/nullable-reads-2026-12-04.md: a read that can miss is `T?`.

Problem: on that branch, each compiles on js, erlang and rust:

```brevity
@g = (xs List[Anything]) -> {
  x Anything = List.first(xs)
  return x
}
@h = (xs List[Anything]) -> {
  x Anything = xs[0]
  return x
}
```

`nullableElement` (`src/type_infer.js`) still treats `Anything` as holding null:

    if (e === 'Anything' || members(e).includes(null)) return e;

so a read that can miss on a `List[Anything]` is typed `Anything`, not `Anything?`. On a
`List[Integer]` the same binds are refused, which is right.

Expect: `List.first`, `List.last`, `List.at`, `find` and `xs[k]` on a `List[Anything]` give
`Anything?`: refused into `x Anything`, taken into `x Anything?`, through `as Anything` or `??`.
`front` tests.

## Closed (2026-12-29)

Merged into `a-value-that-doesn-t-fit-its-written-type-compiles`.
