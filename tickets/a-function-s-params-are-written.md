---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-s-params-are-written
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

## Done (2026-12-08)

- Refused in `refuseUntypedParams` (src/validate.js): a named function's, a local function's
  (a lambda bound to a name) and a class constructor's untyped param. The parser leaves an
  untyped param `null` where it made it `Anything` (and `@name` in a constructor). A
  compiler-made forwarder (`classbase__…`, src/singleton_classes.js) takes `Anything`.
- Consequence: a bare param (`x -> …`, `a, b -> …`) takes no type, so a bare-param function
  bound to a name is refused; the bare form serves a lambda written where it's passed.
- Not here: `fromSlot` (src/parser.js) is a clause list applied to its subject, a lambda written
  where it's used; validate types its head from the subject (`typeSlotLambdas`). It goes with
  `a-lambda-s-param-takes-its-type-from-where-it-s-passed`.
- The tests that ran a generic untyped param (`untyped_param_arithmetic`, a rename to a local of
  no type in `param_rename`, bare named functions) are refusals; others write their types, and
  `Anything` where a param takes any value.
- Found: `an-instance-passed-to-an-actor-param` (Exterminate): an instance isn't assignable to
  `Actor`, and erlang/rust mis-reply a call on an `Actor` param.
