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

## Folded into `a-rebind-of-another-type-compiles` (2026-12-08)

Its commit (aef8aa80 on `t/a-typed-destructure-item-doesn-t-check-its-value`) is on that branch,
which lands it.
