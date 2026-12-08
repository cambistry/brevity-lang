---
created: 2026-12-08
---
# Tests for the packed-reply marks

From review of `an-instance-call-s-tail-unwrap-is-marked-in-the-ast` (accepted 2026-12-08). It
moved each target's tail unwrap from a search of the generated code to a mark set where the call
is generated (rust `instancePackedReplies`, erlang `packedReplies`), and `erlEachCall`'s writer
test from the callee's `!` to `replyOrSelf`. One case covers it: a function whose value is a
service call. Wanted, as runtime tests on every target:

- **Each packed send path, as a function's value:** a held instance, a self-spawned one, a
  child, an instance in a cell, a reference field's send, a remote. Each replies its one value,
  once. A path whose code isn't marked replies its packed form, so a missed `packed(…)` shows.
- **A lambda ending in a writer, in a List function** (`List.map(xs) (x) -> { w!(x) }`): an
  actor's own writer, and a writer bound locally in a handler. `replyOrSelf` is set only for
  calls of the actor's own functions (`markReplyShapes`, src/call_types.js); if a local writer
  isn't among them, its reply's emptiness goes unseen on erlang. Fix that if so.
- **A writer with a declared reply type** at the same place: its value, not an empty reply.

## Blocked

Waits on `infer-type-types-actor-function-and-anything-values` (Review) landing. Done on
`t/tests-for-packed-reply-marks` (WIP commit): `__tests__/classes/packed_replies.test.js`, each
packed path as a function's value and the writer lambdas; fixes for what it found: erlang marks a
handler-local writer's call `replyOrSelf` (src/call_types.js), rust binds a handler-local function
called from a lambda, a ref-field callback as a function's value is awaited on erlang and rust and
typed by its field's reply (src/call_types.js). Left: "on an instance a function replied" fails on
erlang and rust (the null-address bug that branch fixes). Next, once it lands: rebase, run the
file on every target, the full suite, ready. Filed: `a-function-field-built-here-holds-the-function-not-its-address`.
