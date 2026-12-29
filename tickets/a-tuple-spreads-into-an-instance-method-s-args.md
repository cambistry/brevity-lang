---
created: 2026-12-23
---
# Fix: a tuple doesn't spread into an instance method's args

Left by `tuple-is-no-type`'s review (2026-12-23).

Problem: a tuple standing as a positional arg spreads into the call's args
(notes/tuple-is-no-type-2026-12-23.md): `f(t)`, `Box(t)` and `@add(t)` do, on every target. An
instance's method doesn't:

```brevity
two = () -> { return 1, 2, k: "a" }
Box = () -> *{
  @add = (a Integer, b Integer, k: Text) -> a + b
}
@go = {
  b = Box()
  ...t = two()
  return b.add(t)                  // refused; expect 3
}
@written = { return Box().add((1, 2, k: "a")) }   // refused; expect 3
```

`'Box.add()' call doesn't match any signature: (Integer, Integer, k: Text). Got 1 positional,
named: (none).` The method-arg check (`src/validate.js` `checkMethodCallArgs`, in
`validateBody`) counts the args before `spreadTupleArgs` spreads them, though the spread handles
`DotCallExpr`.

## Expect

- `b.add(t)` and `b.add((1, 2, k: "a"))` reply `3` on js, erlang and rust; a name written
  beside the tuple wins, as for a function.
- The same for a method of a public class and a remote actor's op, where they take a held tuple.
- A `front` test of the lowering and a runtime test beside `__tests__/core_types/tuple_spread.test.js`'s.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `b.add(...t)` and the tuple written out reply `3` on js, erlang and rust, a public class's method too, a name written beside the tuple winning. A remote op takes the spread as well (its request read on js and erlang). The bare `b.add(t)` of the ticket is refused by the later rule: several values are placed only by `...` (notes/several-values-take-the-spread-2026-12-28.md).
