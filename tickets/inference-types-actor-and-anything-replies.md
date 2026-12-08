---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/inference-types-actor-and-anything-replies
---
# Inference types actor and `Anything` values itself

From review of `a-bind-of-a-value-nothing-types-is-a-compile-error` (accepted 2026-12-07 with this
follow-up).

That ticket refuses every bind `typeUntypedBinds` leaves untyped, except the kinds kept untyped on
purpose. Which are which, `refuseUntypedBinds` (`src/validate.js`) decides by tracing syntax:
`isActor` (a construction, a class's name, a `!` write on an actor, a document's self reply),
`known` (functions, live text, changed tuples, an element of an `Anything`) and `callReplies`
(walks a called function's replies for functions, actors, untyped params). A second inference,
though one that only exempts: a shape it misses is refused, never let through.

Want: inference types those values itself (`Actor`, an instance's type, `Anything`, a function's
type), so the refusal is only "no type → error". Then delete `isActor`, `known` and
`callReplies`. The tests of both tickets stay green; a value the tracing recognised and inference
doesn't is a gap to fix, never an exemption.
