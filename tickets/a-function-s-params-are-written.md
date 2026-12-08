---
created: 2026-12-08
---
# A function's params are written

Step 2 of `investigate-every-name-is-typed`'s sequence (its Decision, 2026-12-08). After
`inference-types-actor-and-anything-replies`.

A function defines the interface its callers meet: its params' types are written, never taken
from its callers. An untyped param of a named function, a handler or a local one, is a compile
error at the param. The parser's silent `Anything` for an untyped handler param (`fromSlot`,
src/parser.js) goes. `Anything`, written, is the param that takes any value.

Not here: a lambda written where it's passed, whose params take their types from the param it's
passed to (`a-lambda-s-param-takes-its-type-from-where-it-s-passed`).

So callers never type a param: no disagreeing callers, no recursion case, no chains of untyped
callers. A function passed as a value (`&g`) is checked against the param it's passed to.

Breaks today (the report): a handler's untyped param in 11 test files, a local function's
(`apply = (n, f)`) in 19, none in the board. Write their types; a generic one is `Anything` or
waits on `generic-function-args-2026-11-03.md`'s declared type params.

`notes/every-name-is-typed-2026-12-08.md`'s source (3), "its callers'", and its "callers that
disagree" and "recursion" questions are superseded: say so in the note.
