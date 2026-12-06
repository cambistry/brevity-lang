# A type value destructures only by spread — 2026-12-05

Supersedes, in `a-type-s-value-under-destructure-and-as-2026-11-28.md`, "Fields are read by
destructure, including under-destructure", and, in `spread-reads-a-type-s-fields-2026-12-05.md`,
"A destructure reads the stored fields". The rest of both stands: a declared `as` takes
precedence, no clause converts its own param, a one-field type may present itself as its
field's type.

Also supersedes, in `session-2026-03-04.md`, `s = a, b` "kept whole in Assign": a one-name bind
of an Object takes its one positional value, and `s Object = a, b` keeps it whole.

## Types keep their integrity unless prodded

A declared type's value is one value. It isn't destructured, and isn't read as one of its fields,
until it is spread:

```brevity
type T(Integer, Integer, Integer)
t = T(1, 2, 3)
x = t                 \ a copy: x == t
(x) = t               \ the same: parentheses are transparent
x, y, z = t           \ error: t is a T, not an Object
x, y, z = ...t        \ 1, 2, 3, typed from the declaration
x Integer = t         \ error: a type mismatch, unless T presents itself as an Integer
x, _, _ = ...t        \ the first field
x, ... = ...t         \ the same
type S(Text)
text = ...S("hi")     \ "hi": the one field
x = ...t              \ error: Arity mismatch, three positional fields for one name
```

## An Object accounts for every positional slot

An Object destructures. Every positional value is taken by a name, `_`, or a `...` that takes the
rest; named fields may be left.

```brevity
x = Object(1)         \ 1: the same expression as x = (1), or x = 1
x = Object(1, 2)      \ error: Arity mismatch; the same as x = (1, 2), or x = 1, 2
x = (1, k: 2)         \ 1: the same as x = 1, k: 2; the named value left
x = (a: 1)            \ error: Arity mismatch, no positional value to take
x Object = 1, k: 2    \ the Object itself
(x) = (1)             \ 1: a parenthesised expression is an Object
(x) = 1, 2            \ error: Arity mismatch
(x, _) = 1, 2         \ 1
x, ... = 1, 2         \ 1
x, y = 1, 2, 3        \ error: Arity mismatch
x, :k = (1, k: 2)     \ 1, 2
```

Where the Object is written out, or comes from a call whose reply's shape is known, a mismatch is
a compile error; where its shape is known only when it runs, the destructure fails there.

`Object(…)`, `(…)` and a bare `1, k: 2` are one expression: a one-name bind of any of them takes
its one positional value. The Object itself is bound by its type, `x Object = …`.

A scalar or a List has no fields: `...n`, n an Integer, is a compile error. A File holding a type
is read by its content's spread: `raw = ...f` is the stored text.

## Reasons

- A type is a named whole; reading it as its parts is a choice the code should show. The spread
  is that mark, and it is the one way in, so `x Integer = p` can't quietly mean "the first field".
- An Object is anonymous parts: it has no integrity to keep, and destructuring is what it's for.
  Accounting for every positional slot catches a reply that grew or shrank; named slots are
  looked up by name, so leaving some is safe.
- Parentheses never change meaning: `(x) = v` is `x = v`.

## Open

- The spread inside a param's destructure: `a-param-destructures-a-type-s-fields-by-spread`.
