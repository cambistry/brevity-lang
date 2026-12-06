---
created: 2026-12-05
---
# A param destructures a type's fields by spread

Follows `types-can-project-as-their-underlying-type-profile-or-single-type`
(notes/spread-reads-a-type-s-fields-2026-12-05.md): `x = ...v` reads a type's stored fields
in a body. Want the same in a param, so a type's function takes its fields where it takes its
value:

```brevity
type Label(Text) {
  as Text = ((...t)) -> "<#{t}>"          \ t: the stored Text
}
type Point(Integer, Integer) {
  product = ((a, b)) -> a * b             \ or ((...a, b))?
}
```

Depends on the other param-destructure work (`nested-destructuring-in-params`, `a-function-takes-its-params-from-part-of-an-input-object`).
To settle: the spelling of a destructured param (the inner parens), and whether a many-field
destructure there needs the `...`, since a destructure reads the fields anyway.

## Unblocked (2026-12-06)

`nested-destructuring-in-params` settled the spelling: a type pattern
(`notes/type-patterns-2026-12-06.md`), no spread in a param.

```brevity
type Label(Text) {
  as Text = (Label(t)) -> "<#{t}>"
}
type Point(Integer, Integer) {
  product = (Point(a, b)) -> a * b
}
```

This is that ticket's form used in a type's own functions: likely done by it, or a test of it.

## Blocked

Waits on `nested-destructuring-in-params` (Blocked, on its own question), which builds the type
pattern and, by its `Who builds it`, the param form for a type's value. On its branch,
`Point.product = (Point(a, b)) -> a * b` and `raw = (Raw(r)) -> r` already work; a pattern in an
`as` clause doesn't yet, and is noted there as its next step. Once it lands: check both forms here
run on js, erlang and rust; if they do, this closes with no code of its own.

