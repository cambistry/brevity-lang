---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-type-value-destructures-only-by-spread
---
# A type value destructures only by spread; an Object's positional slots are all accounted for

## Decision (the user, 2026-12-05)

Types, unlike Objects, don't destructure automatically: they keep their integrity unless
prodded with `...`. Parentheses are transparent.

```brevity
type T(Integer, Integer, Integer)
t = T(1, 2, 3)
x = t                 \ a copy: x == t
(x) = t               \ the same: a copy
x, y, z = t           \ error: t is not an Object
x, y, z = ...t        \ valid: t has 3 positional fields
type S(Text)
s = S("hi")
text = ...s           \ valid: s has one field ("hi")
```

An Object destructures, and every positional slot is accounted for; named slots are forgiving.

```brevity
x = Object(1)         \ 1: the same expression as x = (1), or x = 1
(x) = (1)             \ 1: a parenthesised expression is an Object
x = Object(1, 2)      \ error: Arity mismatch
(x) = t, t            \ error: Arity mismatch
(x, _) = t, t         \ valid
(x, ...) = t, t       \ valid; any of these with or without parentheses
```

Error messages say "Arity mismatch" plainly, not the current advice-laden text.

## Today (probed on js before starting)

- `(x) = t`: an error on a type of many fields, the field on a type of one. Wants a copy.
- `x = Object(1)`: compile error ("requires a type annotation"). Wants 1.
- `(x) = (1)`: runtime fault; `(1)` parses as a parenthesised 1. Wants 1.
- `x = Object(1, 2)`: "Cannot assign 2-arity Object to 'x' — use ': Object' type annotation".
  Wants "Arity mismatch".
- `x, y, z = t` on a type: works. Wants an error.
- `x, y, z = ...t`, `x = ...t` (one field): work (d7a6e71b).
- `x = ...t` on a type of many fields: an error, as wanted.

## Decision: the typed under-read goes (the user, 2026-12-05)

`x Integer = Point(3, 4)` is a type mismatch (unless Point presents itself `as Integer`): it
opened a type that wasn't prodded. The first field is read `x, _ = ...Point(3, 4)` or
`x, ... = ...Point(3, 4)`; `x = ...Point(3, 4)` is an arity mismatch (two positional fields
for one name). The name's type comes from the type's declaration.

## Scope as built

- An Object written out (`Object(1, 2)`, `1, 2`) or a call whose reply's shape is known: a
  compile error when its positional values aren't all accounted for.
- An Object whose shape is known only when it runs: the same check, at run time, on each
  target (js, Erlang, Rust).
- Named values are forgiving everywhere: `x = Object(1, k: 2)` and `x = ...m` (one positional
  field, named ones) take the positional.
- `Object(…)`, `(…)` and a bare `1, k: 2` are one expression (the user, 2026-12-05): `x = (1, 2)`
  and `x = 1, 2` are arity mismatches, `x = (1, k: 2)` is 1, `x = (a: 1)` is an arity mismatch
  (no positional value). The Object itself is bound by `x Object = …`.
- A scalar or List has no fields to spread (`...n` is a compile error). A File's text is
  `raw = ...f`; the compiler's own File and update lowerings read by spread.
