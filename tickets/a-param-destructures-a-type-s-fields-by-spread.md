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

## Blocked

Waits on the user, and on tickets not yet done:

1. **The tickets before it.** `nested-destructuring-in-params` (To Do) and
   `a-function-takes-its-params-from-part-of-an-input-object` (Plan) settle how a param
   destructures at all; `a-type-value-destructures-only-by-spread` (WIP, pro3) settles the body
   form this mirrors. Should this wait for all three, or go ahead on the body form alone?
2. **The spelling** of a destructured param: the inner parens, `((...t))`, as above? Leaning yes:
   a param list inside the param list reads as "this one param, taken apart".
3. **Whether a many-field destructure needs `...`** there: `((a, b))` or `((...a, b))`. Leaning
   `((a, b))`: the inner parens already say "destructure", and `...` there would read as a rest.
   For one field, `((...t))` keeps the `...`, since `((t))` would bind the value whole.

Nothing done yet: no branch.
