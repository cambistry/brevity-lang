---
created: 2026-12-05
---
# `Object(…)` and `(…)` are one expression on a bind

Follows `a-type-value-destructures-only-by-spread`
(notes/a-type-value-destructures-only-by-spread-2026-12-05.md, Open). The user: "`x = Object(1)`
… is *precisely* the same expression as `x = (1)`", and `x = Object(1, 2)` is an arity mismatch.
Today the two differ on a bind of one name:

```brevity
x = Object(1, 2)      \ Arity mismatch
x = (1, 2)            \ the Object, bound whole
s = a, b              \ the same
x = Object(1, k: 2)   \ 1: the named value left
x = (1, k: 2)         \ the Object, bound whole
```

Taken literally, `x = (1, 2)` and `s = a, b` become arity mismatches and `x = (1, k: 2)` is 1.
A literal Object of several values bound whole to a name is tested
(`core_types/structure_literal.test.js`, "RHS object literal", "an Object in parens on a bind")
and used. Undecided:

- Whether a literal of several values bound to one name stays a whole-Object bind, or needs
  `x Object = …`.
- A named-only literal, `x = (a: 1, b: 2)`: there's no positional value to take, so a one-name
  bind would be an arity mismatch unless it binds the Object.
