---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-call-s-tail-unwrap-is-marked-in-the-ast
---
# An instance call's tail unwrap is marked in the AST, not found in generated code

From review of `fix-an-instance-s-cell-read-through-a-reference-gives-null` (accepted 2026-12-07).

A function whose value is a call on an instance (`@name = { peer.name }`) replies that call's
packed reply; typed as one value, it unwraps it. Where each target decides that is fragile:

- **rust** (`src/codegen/rust/handlers.js`, `genRustPublicFnCode` and `genRustChildPublicFnCode`):
  `/_dispatch_at\(/.test(raw)`, a search of the generated Rust. A change to that call's name or
  shape silently stops the unwrap.
- **erlang** (`src/codegen/erlang/program.js`, `erlTailReply`): any `DotCallExpr` whose type is a
  plain string is unwrapped with `bv_object_one`, wider than the case: a dot call already giving
  its value would be unwrapped again.

Want: the lowering that makes the call (`lowerBareMemberCalls`, `src/bare_calls.js`) marks the
node (an instance call, its reply packed), and both targets unwrap on that mark alone. Tests:
the cases in `__tests__/classes/instance_cell_reads.test.js` stay green, plus one dot call of
another kind as a function's tail on erlang, replying its value once.

## Also (from review of `fix-reactive-reads-through-instances-lose-subscriptions`, 2026-12-07)

Two more of the same kind, in that ticket's erlang:
- `erlTailReply` (src/codegen/erlang/program.js) unwraps a tail call on an actor of a type not
  known by a regex on the generated code: `/bv_object_pack\(bv_(child|inst)_call_\(/.test(val)`.
  The same mark on the node settles it.
- `erlEachCall` (src/codegen/erlang/expressions.js) takes a lambda as ending in a writer, whose
  reply may hold nothing, when its tail callee's name ends in `!`. Decide it from the callee's
  reply, not its spelling.

## Decision (2026-12-08)

The mark is set where each target generates the call, not in `lowerBareMemberCalls`: lowering
can't tell which calls a target packs (a held instance, a self-spawned one, a cell's, a child's
or a remote's differ per target). rust marks the instance calls it emits (`instancePackedReplies`,
src/codegen/rust/expressions.js); erlang marks each packed reply with its kind (`packedReplies`:
`instance`, or `call` for another actor's awaited reply). Neither target reads its generated
code. `erlEachCall` reads `replyOrSelf`, set on a call of a function that can reply self
(src/call_types.js, beside `replyShape`).
