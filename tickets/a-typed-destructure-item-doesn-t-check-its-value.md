---
created: 2026-12-07
---
# A typed destructure item doesn't check its value

Found on `parallel-assignment-declares-public-cells`. A typed item of a destructure takes any
value, while the same bind on a line of its own is refused:

```brevity
@b = (k Integer) -> {
  x Integer, y = "s", 1        \ compiles
  return x: x
}
```

`x Integer = "s"` alone: "Cannot bind 'x Integer' to a value that is Text. Annotate 'x Text', or
coerce it with 'as Integer'". The same at the actor's level, and from a call's reply
(`f = () -> { return "s", 1 }`, `x Integer, y = f()`), and for a cell item
(`a *Integer, b = "s", 1`).

Want: each typed item checked as its own line's bind is, the message naming the item as written.
A cell item's pattern carries `shown` (`a *Integer`) for that; in a body its local is hidden
(`a__cell`, src/parser.js `lowerCellDestructures`) and must never be named.

## Blocked

Readying waits on the user (2026-12-08): `review.mjs` brings `main` up to `origin/main`, and the
main checkout's uncommitted edit to `notes/tuple-is-a-form-2026-12-07.md` overlaps what
`origin/main` changed there (ec083d8a). Commit, merge or discard that edit.

Done, on `t/a-typed-destructure-item-doesn-t-check-its-value`: committed, full suite green
(19632, opre 87). Next: `node kanban/review.mjs a-typed-destructure-item-doesn-t-check-its-value
--test "npm run test"`.
