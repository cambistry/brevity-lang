---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/d7a6e71b1d2833956ecb3b84c01d712be3908982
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

## Blocked

Waits on the user: the four questions below. Nothing built; no branch.

What exists (`src/type_value_reads.js`, `__tests__/types/type_value_reads.test.js`): a typed
read `x T = v` / `v as T` takes the whole value, else a presentation `as P`, else the first
positional field. A full destructure (`x, y = v`) reads the stored fields, never a presentation,
so a type of two or more fields already reads its raw fields inside its own clauses. The gap is a
one-field type (`x T = v` with T its field's type is the under-destructure, which a presentation
as T takes over), and reading the whole stored profile as one value.

1. **Spelling.** (a) `%` before a name where a name is bound: a param (`as Text = (%t) -> …`)
   or a destructure's names (`%a, %b = current`). Lexically free: `%` is binary only, and no
   operand stands there. (b) A one-name destructure form that is always raw (`(t) = v`), but
   `(t)` already reads as a parenthesised name. (c) An operator on the value (`v%`, `raw(v)`),
   which reads as an expression anywhere. Leaning: (a).
2. **Where.** Only in the type's own block (its `as`, `set`, functions): outside, a destructure
   reads the fields, and a raw read past a presentation is the type's own business. Leaning:
   only inside.
3. **One name on a many-field type.** `%p = point` binds the profile, an anonymous
   `(Integer, Integer)`; on a one-field type, the stored value. `%a, %b = point` binds each
   field. Leaning: as stated.
4. **The arity-1 rule** (`type Num(Integer) { as Integer = … }` doesn't compile). Its reasons
   were two: the clause can't read its field (`%` answers this), and wrapping then unwrapping to
   the same type mustn't give something else. Leaning: lift it, so `Markdown(Text)` can present
   `as Text` as its body; a presentation is the type's choice, and `%t` is the stored value.
   The rule that a clause doesn't convert its own param to its own type stays.

Next, once answered: decisions into a note (superseding the arity-1 section of
`a-type-s-value-under-destructure-and-as-2026-11-28.md`), then a build ticket.

THOUGHT

Use spread to get a single raw value:

type X(Text) {
  raw = (x) -> r = ...x
}

In general, does destructure ALWAYS get the raw underlying values?

type Y(Integer, Integer) {
  product = (current) -> { a, b = current; a * b }
}

If so, then spread is on solid ground.

## DECISION

Implement the prefix spread operator used in the above way.

This is a general language feature for types. They destructure to their underlying fields, with type inference. 
The only trick is destructuring a single field, which can be done with field = ...t, both inside a type
and by any other consumer.

File another ticket to make this work in param destructuring, which is dependent on other param destructure work.

PASS on the % operator.

## NOTE

Inside a type the following would be a compiler error:

type T(Text) {
  as Text = (current) -> { t Text = current } \ or: `current as Text`
}

since that would be recursion.



