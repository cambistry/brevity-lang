---
created: 2026-12-07
---
# Design: a tuple pattern in a param

Today: `a-tuple-is-a-form-not-a-type` removed the `Tuple` type, and with it the param pattern `(o
Tuple(x Integer, y Integer))` (`__tests__/destructure/type_patterns.test.js`), which took a tuple
param apart in the header. There is no such form: a param is typed by its shape (`(o (x: Integer, y:
Integer))`) and taken apart in the body (`:x, :y = o`).

Decide: (settled below) whether a header destructure of a tuple param is wanted, and its form (e.g.
`((x Integer, y: Integer))`, a param that is a pattern), or the body destructure is the way.

## Decision (2026-12-07, the user)

No header pattern: a tuple param is typed by its shape and taken apart in the body
(`:x, :y = o`). Nothing to build.
