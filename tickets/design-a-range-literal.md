---
created: 2026-12-04
---
# Design: a range literal

`a-range-of-integers-to-iterate` settled `List.range(n)`, `List.range(a, b)` and
`List.range(a, b, step)` (half-open; step's sign the direction; an empty range `[]`). A literal,
`a..b`, is this ticket, possibly as its own data type (a range that isn't a List until it's
iterated).

To decide: inclusive or exclusive (or both spellings); a step; whether it is a List or a type of
its own, and what takes it. The lexer refuses `..` after a name and reads `...` as the ellipsis,
and `0..5` meets `0.5`.
