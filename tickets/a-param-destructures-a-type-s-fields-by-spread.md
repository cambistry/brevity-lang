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

Rechecked 2026-12-06: `a-type-value-destructures-only-by-spread` has landed (Done);
`nested-destructuring-in-params` is Blocked on the user (the param slot's spelling: `((x, y))`,
its type after the pattern). This waits on that alone.

Waits on two tickets (the user, 2026-12-05: "Perhaps. Dependencies?"):

- `a-type-value-destructures-only-by-spread` (Review): the body form this mirrors. Its decision
  (a type doesn't destructure without `...`; parens are transparent) means a type's fields in a
  param take the spread too: `((a, b))` on a `Point` would contradict it.
- `nested-destructuring-in-params` (To Do): how a param destructures at all
  (`((x, y) Point)`, `((x, y) = point Point)`). The spelling here follows from it, so it isn't
  settled here.

Not a dependency: `a-function-takes-its-params-from-part-of-an-input-object` (Plan), the wider
question of partial args and call-site spread.

When both have landed: take the param-destructure form from the second, add the `...` case for
a type's fields, as the first does in a body. Nothing done yet: no branch.
