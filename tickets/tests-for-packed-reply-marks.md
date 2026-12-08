---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/commit/a608d0d92fbff14150294fe0ea42dda3b875b648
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

## Done (2026-12-08)

- `__tests__/classes/packed_replies.test.js`, every target: as a function's value, a call on a
  child, on an instance in a cell, on one the function built, a reference field's callback (its
  address the caller's), and a remote (beside it in `instance_cell_reads.test.js`). A held
  instance a function replied is on `infer-type-types-actor-function-and-anything-values`
  (`value_types.test.js`), whose fix it needs. A lambda ending in a writer, in `over`: the
  actor's own, one bound in the handler, one declaring its reply type (in `List.map`).
- Fixed what they found: a handler-local writer's call is marked `replyOrSelf`
  (src/call_types.js), so erlang reads its empty reply; rust binds a handler-local function a
  lambda calls (statements.js); a reference field's callback as a function's value is awaited on
  erlang and rust, and typed by its field's one reply (call_types.js).
- Filed: `a-function-field-built-here-holds-the-function-not-its-address` (Exterminate): a field
  filled with `&own` here holds the function, not its address, on every target.
