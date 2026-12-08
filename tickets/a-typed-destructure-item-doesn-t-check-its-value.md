---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-typed-destructure-item-doesn-t-check-its-value
---
# A typed destructure item doesn't check its value: a cell item in a body

Found on `parallel-assignment-declares-public-cells`. The check itself is on `main`: folded into
`a-rebind-of-another-type-compiles` (1c9487b6), each typed item of a destructure is checked as its
own line's bind is, named as written. `__tests__/destructure/typed_items.test.js` covers a tuple
written out, the actor's level, a call's reply and a cell item at the actor's level.

Left: a cell item in a body. There its local is hidden (`a__cell`, src/parser.js
`lowerCellDestructures`) and must never be named. It works on `main` (probed 2026-12-08), untested:

```brevity
@go = {
  a *Integer, b = "s", 1
  return a
}
```

"Cannot bind 'a *Integer' to a value that is Text. Annotate 'a *Text', or coerce it with
'as Integer'".

Tests: that case in `typed_items.test.js`'s compile errors, the message whole. Test-only: its
branch runs only that file (memory/testing.md).
