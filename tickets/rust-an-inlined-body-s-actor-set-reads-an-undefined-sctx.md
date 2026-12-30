---
created: 2026-12-09
---
# Fix: Rust: an inlined body's actor set reads an undefined `sCtx`

Problem: in `src/codegen/rust/statements.js`, `handleTypedAssign_FunctionCallExpr`: the branch
inlining a callee's body handles an `ActorSetStatement` with `genRustActorSet(bs, typeEnv, sCtx)`,
but the function has no `sCtx` (eslint `no-undef`, on `main` since 044595b5). Reaching that branch
throws a ReferenceError in codegen, not a Brevity error.

Not reproduced from source yet: a typed bind of a call to a writer that sets an actor (`b <- n: k`
in `bump!`, `r Integer = bump!(k)` in `@go!`) stopped earlier, at "Cannot set 'b': it doesn't name
an actor" (a file-level instance).

Expect: the branch generates the set, or is gone. Find a shape that reaches it (an actor param, or a
class's cell), then pass the context the other handlers pass, or drop the branch if nothing reaches
it.

Tests: runtime, every target, of the shape found; else a removal of the dead branch.

## Closed (2026-12-29)

Merged into `a-set-on-a-held-actor-or-an-outer-cell-is-lost`.
