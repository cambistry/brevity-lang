---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/4e70af6d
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

## Done by nested-destructuring-in-params (2026-12-06)

Landed in 4e70af6d, no code of its own: both forms here, `as Text = (Raw(r)) -> "<#{r}>"` and
`product = (Point(a, b)) -> a * b`, are tested on js, erlang and rust in
`__tests__/destructure/type_patterns.test.js`.
