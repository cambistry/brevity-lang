---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/95872e8ea63292ff6f5bdf8749a889d5f2063f51
---
# js should call a private function or lambda directly, not as a message to itself

From `profile-the-bv-board`: about 60% of a bv board key's CPU is `#selfSend` → `#dispatch`: a private function or a lambda (one per element of a `List.map`) is called as a message to the actor itself, a pending promise and a scan of ~100 handler arms with their type checks. Some functions already compile to direct methods (`#titleOfFn`); find why others don't (`~cardOf`, `~rowOf`, `~_lambda_9`), and call them directly wherever the callee is local, keeping the semantics a self-message gives (its order, its `(:from)`). Measure with `node kanban/profile-bv.mjs`.

Note: this must be a compiler optimization pass, not core compilation, and must be provable the same as the rigorous approach.


## Rejected 2026-12-05

Built inside js codegen (`src/codegen/javascript/classes.js`, `expressions.js`), against the
ticket's own condition: "this must be a compiler optimization pass, not core compilation, and
must be provable the same as the rigorous approach." No pass, no switch to turn it off, no
tests of its own: the suite was its only proof. Undone by
`undo-js-direct-local-calls-until-they-are-a-pass`; the optimisation comes back as a pass
(`own-function-calls-are-direct`), as `optimisation-flatten-single-construction-classes-on-rust`
did it.

Answered by 95872e8e (undo-js-direct-local-calls-until-they-are-a-pass).
