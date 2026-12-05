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
