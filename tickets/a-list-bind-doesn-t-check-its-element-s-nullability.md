---
created: 2026-12-26
---
# Fix: a List bind doesn't check its element's nullability

Found reviewing `anything-excludes-null-and-anything-admits-it` (2026-12-26); on `main` before it.

Problem:

```brevity
@go = (xs List[Integer?]) -->
  ys List[Integer] = xs          \ compiles: a List that may hold null bound to one that holds none
  return v: 1
end @go
```

An arg is checked (`g(xs)` into `(xs List[Integer])`: `'List[Integer | null]' is not assignable
to 'List[Integer]'`); a bind isn't. The same once `Anything` holds no null: `ys List[Anything] =
xs`, `(xs List)`, compiles.

Expect: each refused, naming the element; `front` tests. Ask what else binds or writes a List (a
cell, a write, a named reply, a term's field) and judge its element as the arg's check does.

## Closed (2026-12-29)

Merged into `a-value-that-doesn-t-fit-its-written-type-compiles`.
