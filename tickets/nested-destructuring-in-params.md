---
created: 2026-11-29
---
# Nested destructuring in params

fn = ((x, y) = point Point) {}
fn = ((x, y) Point = point) {} \ not sure about this one
fn = ((x, y) Point) {} 
fn = ((x, y)) {} \ kinda fights against parenthesis transparency, but maybe
etc

## Blocked

Waits on the user (2026-12-06): the spelling. Settled already: a parenthesised param slot is one
positional arg destructured (`receiving-from-2026-11-30.md`: `(x, y, (:from))` rejected for that
reason), and a declared type's value destructures only by spread
(`a-type-value-destructures-only-by-spread-2026-12-05.md`: `(x, y) = p` is an error for a
`Point`, `x, y = ...p` reads its fields).

1. **An Object arg.** Leaning: `fn = ((x, y)) -> …`, one arg, its two positional values; the
   slot is a pattern, so parenthesis transparency (an expression's) doesn't apply. Named too:
   `((x, k: y))`.
2. **The slot's type.** Leaning: after the pattern, as after a name: `((x, y) Object)`.
   `((x, y) Point = point)` dropped: a param's `=` is its default elsewhere?
3. **The whole kept beside its parts.** Leaning: `((x, y) = point)`, read as the body's
   `x, y = point` with `point` named; typed `((x, y) = point Object)`. Or leave it out: a
   function that wants both takes `point` and destructures in its body.
4. **A declared type's fields.** By the body's rule the slot must spread. Leaning:
   `(...(x, y) Point)`, read as `x, y = ...arg`; `((x, y) Point)` with a Point is the same error
   as in a body. (`a-param-destructures-a-type-s-fields-by-spread` waits on this.)

Done: nothing (no branch). Next, on an answer: the parser's param slot, js/erlang/rust binding
(each target's destructure code reused), tests per form and its errors, a note.
