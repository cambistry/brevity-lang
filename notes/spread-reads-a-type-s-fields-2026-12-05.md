# Spread reads a type's fields — 2026-12-05

Supersedes "An arity-1 type can't present itself as its field's type" in
`a-type-s-value-under-destructure-and-as-2026-11-28.md`. The rest of that note stands.

## A destructure reads the stored fields

Superseded by `a-type-value-destructures-only-by-spread-2026-12-05.md`: a type's value is destructured only from its spread.

A destructure always reads a type's stored fields, never its `as` clauses, and its names take the
fields' types:

```brevity
type Point(Integer, Integer) {
  product = (p) -> { a, b = p; a * b }    // a, b: Integer
}
```

## `...v` reads them as they are

A prefix `...` is a value's parts, as in `(...args)` and `a, ... = args`. As what a bind or a
destructure binds, it reads the stored fields, never through a presentation:

```brevity
type Label(Text) {
  as Text = (label) -> {
    raw = ...label       // the stored Text
    "<#{raw}>"
  }
}
l = Label("hi")
t Text = l               // "<hi>": the presentation
r = ...l                 // "hi": the field
a, b = ...p              // the same as a, b = p
```

- `x = ...v` (or `x T = ...v`) takes the one positional field of a value of nothing else, as
  the one-name destructure does; a value of more fields is destructured instead.
- Inside the type and by any other consumer alike.
- Anywhere other than a bind or a destructure's source it is a compile error. A call's args and
  a reply's fields keep their own `...`, the spread into them.
- Postfix `...` after a call stays fire-and-forget: the position decides.

## A one-field type may present itself as its field's type

Its clause reads the field by `...`, so it never needs to convert its own param. The rule that a
clause doesn't convert its own param to its own type stays: inside `as Text`, `t Text = label`
and `label as Text` are compile errors (they would call the clause itself).

## Rejected

- **`%` before a bound name** (`as Text = (%t) -> …`): a new sigil for what `...` already says.
- **A one-name destructure as the raw read** (`(t) = v`): parentheses should be transparent, and
  `(t) = v` beside `t Text = v` would differ only by them.

## Open

- `...` in a param's destructure (`as Text = ((...t)) -> t`), with the other param-destructure
  work.
