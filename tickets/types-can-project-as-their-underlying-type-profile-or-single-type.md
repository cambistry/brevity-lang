---
created: 2026-12-05
---
# Design: Types can project as their underlying type profile or single type

The user (2026-12-05): a type can present itself as its underlying type profile (its fields,
`(Integer, Integer)`) or, for one field, as that single type. What this requires is a
non-recursive destructuring syntax or operator, used inside the type, to read the raw
underlying field without becoming recursive or confusing.

**Today** (`notes/a-type-s-value-under-destructure-and-as-2026-11-28.md`, not built):
- A typed bind or `as` to the first positional field's type reads that field
  (under-destructure: `x Integer = p`, `p as Integer`), unless the type declares `as T`, which
  then takes precedence.
- Inside `as T = (v) -> …`, `x T = v` or `v as T` would call the clause itself, so it is a
  compile error.
- So a one-field type can't present `as` its field's type at all (`type Num(Integer) { as
  Integer = … }` doesn't compile): the clause has no way to read its field. `type Markdown(Text)`
  can't present `as Text` as its body (`file-views-and-codecs-2026-11-27.md`).

**Want:** an operator or destructure form, valid inside the type's own block, that reads the
stored fields (or the one stored value) as they are, never through the type's `as` clauses. With
it, a type's `as` can be written for its own field's type, and a wrapper can present its raw
profile, as `Signed[T]` / `Verified[T]` would to a child concerned only with the payload
(`generic-types-and-classes`, `grapheme-text-as-a-view-type-over-text`).

**To settle:** its spelling (a form of destructure, or an operator on the value); whether it is
allowed only inside the type's block; how it reads a one-field type (the value) and a
many-field one (the profile, or each field); and whether the arity-1 rule above is then lifted.

## Ideas (the user, 2026-12-05; nothing firm)

Ideally it works as pattern matching directly in the first param of a type function:

```brevity
as Text = %(t) -> …
set field = ((%t), field Text) -> …
set f2 = (current, …) -> { %a, %b = current; … }
```

`%` marks a raw read: the param, or each name a destructure binds, gets the stored field, not the
type's presentation. Noted while filing: `%` is the binary modulo operator (`PERCENT`) and the
wire's function-ref tag (`%f`); as a prefix in a param list or a destructure's names it sits
where no operand does.
