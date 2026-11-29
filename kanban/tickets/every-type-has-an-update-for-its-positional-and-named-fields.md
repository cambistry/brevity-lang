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

## Decisions (2026-11-29)

1. **`_` means "keep this field" in an `update`'s args only** (`T.update`, `.update!`, `<|`);
   anywhere else in a call's args it is an error.
2. **More positional args than the type has fields, or a name it doesn't have, is a compile
   error.**
3. **A one-field type's `<|` replaces its one field:** `ls <| "x"` is the same write as
   `ls <- Lines("x")`.
4. Whether a declared `update` may also take the free one's args: no, it replaces it. The rest
   stays with `review-a-type-s-update-shapes`.
