---
created: 2026-11-29
---
# Every type should have an `update`, for its positional fields and its named ones

From the user, 2026-11-29. Follows `a-type-s-update-entry-gives-its-cells-the-update-operator`,
which gave a type's declared `update` the operator and a free one to a type of named fields
only (its decisions 2 and 3; this ticket replaces them).

```brevity
v <| value             // the first positional field replaced
v <| arg1, arg2        // the first two
v <| _, arg2           // the second; the first kept
v <| pos, key: named   // mixed: a positional field and a named one
```

Want:
- **Every type has an `update`,** a pure function of the type (`notes/type-namespaces-settled-2026-11-27.md`),
  so `T.update(v, …)` gives a new value, `v.update!(…)` writes a cell through it (the automatic
  `!`), and `v <| …` is the operator's spelling of the same. The same args work in all three.
- **Its args are the fields to replace:** positional ones by place, named ones by name; `_` in a
  positional place keeps that field. The fields not given are kept.
- **Parens around the args are allowed and optional** (the user, 2026-11-29):
  `v <| (pos, key: named)` is `v <| pos, key: named`. The parenthesized form is the input
  Object written whole; check what `t <| (status: "done")` parses to today (likely one
  positional value, an Object) and make the two the same.
- **A declared `update` replaces the free one** (as today).
- Through a chain and on a `File[C]`, as `<|` is today.
- Every target.

To settle before code:
- `_` as a positional arg: it exists as a discard in a destructure; check it isn't a form in a
  call's args already, and that it only means "keep" here (or in any call to an `update`).
- More positional args than the type has fields, or a name it doesn't have: a compile error.
- A one-field type (`type Lines(Text)`): `ls <| "x"` replaces its one field, so it is a whole
  write of a new value, the same as `ls <- Lines("x")`.
- Whether a declared `update` may still be called with the free one's args (it replaces it, so
  no), and the review in `review-a-type-s-update-shapes`.
