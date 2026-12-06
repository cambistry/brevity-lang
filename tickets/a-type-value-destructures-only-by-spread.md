---
created: 2026-12-05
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

## Open

- The typed under-read, `x Integer = Point(3, 4)` giving 3
  (notes/a-type-s-value-under-destructure-and-as-2026-11-28.md): it opens a type that wasn't
  prodded. Kept as it is in this ticket unless the user says otherwise.
