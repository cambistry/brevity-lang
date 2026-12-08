---
created: 2026-12-07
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
