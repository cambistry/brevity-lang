---
created: 2026-12-19
assigned: Chriss-Mac-mini
after: the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag, a-body-s-trailing-statement-as-its-value-is-decided-once, the-call-predicates-over-to-are-shared-by-every-target, the-tree-carries-each-node-s-sending-scope-and-each-actor-s-root-path, a-base-layer-s-call-carries-its-to, codegen-s-refusals-are-the-front-end-s
---
# Retire the reply-shape matrix for targeted tests

notes/front-end-tests-2026-12-22.md (the user, 2026-12-22): the matrix's cases move into the two
layers, not simply away.

The user, deciding `run-the-reply-shape-report-s-programs-in-the-suite` (2026-12-19): the matrix
test system is a transitional mechanism, helping get over the large refactor. Take a pass soon to
remove most of it in favour of targeted tests on the edges subject to regression.

In scope: `__tests__/types/reply_shapes.js` (`READS`, `HARVESTED`, `PROGRAMS`), the suite's matrix
tests (`reply_shape_matrix`, `typing_pass_matrix`, `reply_shape_runs`), and
`scripts/reply_shape_report.mjs` (`npm run report:shapes`).

Want: each edge the matrix holds, split as the note splits it.
- The rule it checks (a reply's `ty`, a slot's tag, which shapes are refused) as `front` tests
  against the tree's contract, where `front` doesn't hold it already.
- How a target renders it as a rendering case, built from source, one per node kind and field
  value, beside its neighbours (one script per describe, every target), where the shared tests
  don't hold it already.
- Then the matrix's rows, files and report removed, or kept only where the user wants a sweep. Which
  edges count as subject to regression is the pass's first question for the user.

## Decision (2026-12-28, the user)

notes/reply-shape-matrix-in-two-stages-2026-12-28.md. The replacement keeps the matrix's coverage,
not just its bugs: every read in every reply form in every place, its refusals and its programs.
It is tested in two stages, not multiplexed. Source to tree is the full cross-product, in
`front`, against the contract. Tree to running code is each node kind with each value of its
contract fields, on every target, built from source. Then the matrix tests and `report:shapes` go.

Every harvested row keeps its `front` case and its runtime case, as every row does (the user,
2026-12-28). Stage 1 waits on nothing: the tree carries each reply's `ty` and each slot's tag. The
three rows still decided in codegen are
`the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`'s.

## Waits (2026-12-28, the user)

On `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`: the matrix stays as
the net while that restructure lands, and `front` can check its rows only once it has.

Found in a trial (every shape of `READS` and `HARVESTED`, compiled to the tree): of 3,078 shapes
not refused, every reply node in `f_shape` carries a slot tag: 2,397 static, 398 of their value,
283 spreads. A sweep of them is stage 1's core. Not settled by the tree yet: 243 shapes whose reply
is a body's last statement (the trailing-statement ticket). 72 shapes the matrix doesn't mark
refused don't compile (e.g. "a call of two values", named: `'pair()' replies 2 values, and this
takes one value`); the matrix's compile test skips them by `place.tested`.
