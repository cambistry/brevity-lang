---
created: 2026-11-27
---
# A cell of a view type should take `<-` through `self set`

Design: `notes/file-views-and-codecs-2026-11-27.md`. Depends on `a-one-field-type-declares-self-as-presentations`.

```brevity
type Lines(Text) {
  self as List[Text] = (text) -> split(text)
  self set = (lines List[Text]) {
    over(lines) (line) { if (contains(line, "\n")) { throw … } }
    join(lines, "\n")
  }
}

ls *Lines = Lines("a\nb")
@put! = { ls <- ["x", "y"] }
```

Want:

- `x <- v` into a `*V` cell, where `v` isn't a `V`, dispatches on `v`'s type to the matching
  `self set`. The `set` returns the new positional value, which the cell stores.
- A `set` may take the current positional value first: `self set = (doc, body Text) -> …`.
- A `set` that throws fails the write; the cell keeps its value.
- No matching `set` is a compile error.
- Every target.

**Done (2026-11-27):** in a type's block, `self set = (v T) -> …` or `(current, v T) -> …` is an
entry of the type (src/parser.js, src/type_namespaces.js); `x <- v` into a cell of the type, `v`
another type, calls the set whose written type matches, binds its result as the field's type, and
stores the type built from it. A set that fails fails the write. No match, an untyped written
value, or a type of more fields is a compile error. Also: a destructure of a value of known type
types its items (src/call_types.js); rust's list destructure copies a named list. Tests in
__tests__/types/type_namespaces.test.js.
