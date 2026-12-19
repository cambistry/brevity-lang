---
created: 2026-12-17
---
# Decide: does a split declaration rebind as the one-line form does?

Follow-up of `a-split-declaration-skips-its-type-and-order-checks` (notes/split-declarations-2026-12-17.md,
"Open").

```brevity
@one = () -> {
  a Integer = 1
  a = 2              \ compiles: a rebind, checked against Integer
  return a
}
@split = () -> {
  a Integer
  a = 1
  a = 2              \ refused: "'a' is assigned twice: a name declared without a value is assigned once"
  return a
}
```

That ticket asked for "a declared name is assigned once", so a second assignment to a split
declaration is refused; the one-line form it lowers to takes one. Either the split form rebinds
as the one-line one does (the check drops to "assigned before any read, on every path"), or both
forms are assigned once.

Want: the user's call, then the two forms agreeing, with a test.

## Settled (2026-12-18)

In `a-split-declaration-skips-its-type-and-order-checks`, by the user's ruling on its review: a
split declaration rebinds as the one-line form does, held to its type, in a body and at file level
(notes/split-declarations-2026-12-17.md).
