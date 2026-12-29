---
created: 2026-12-19
assigned: Chriss-Mac-mini
commit: https://github.com/cambistry/brevity-lang/compare/main...t/retire-the-reply-shape-matrix-for-targeted-tests
---
# Retire the reply-shape matrix for targeted tests

notes/front-end-tests-2026-12-22.md (the user, 2026-12-22): the matrix's cases move into the two
layers, not simply away.

The user, deciding `run-the-reply-shape-report-s-programs-in-the-suite` (2026-12-19): the matrix
test system is a transitional mechanism, helping get over the large refactor. Take a pass soon to
remove most of it in favour of targeted tests on the edges subject to regression.

Today, all in scope: `__tests__/types/reply_shapes.js` (`READS`, `HARVESTED`, `PROGRAMS`), the suite's matrix
tests (`reply_shape_matrix`, `typing_pass_matrix`, `reply_shape_runs`), and
`scripts/reply_shape_report.mjs` (`npm run report:shapes`).

Expect: each edge the matrix holds, split as the note splits it.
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

## Done

On `t/retire-the-reply-shape-matrix-for-targeted-tests`. The three bugs its runtime cases turned up
landed first (`fix-erlang-runs-the-statements-after-a-guard-before-it`,
`rust-fails-two-of-the-reply-shape-tests`).
- **Stage 1, `front`:** `__tests__/types/reply_shapes.js` moved to
  `__tests__/front/types/reply_shapes.js`, its rows' runtime fields (`re`, `arg`, `wire`) dropped,
  with `wrongSlots`: each reply's slots (a reply's and a return's fields, a spread's
  `forwardFields`, a tail, a lambda local `w`'s `replyFields`) checked against the row's `ty`: a
  static tag as it admits it (a List's by position, a class's `*` an instance's), and a slot of a
  union or Anything read off its value. `reply_shapes.front.test.js`: every shape of READS and
  HARVESTED in every place (no `tested` flag: all ten), and each PROGRAM's probe. 3,182 green. The
  72 shapes that didn't compile are refusals now, by rule: a composed type with nothing declaring
  it, a tuple written out where one value is taken. Checked against wrong tags: every shape fails
  but those read off their value (Anything, a union), whose `front` rule is that they are.
- **Stage 2, runtime, literal tests:** `__tests__/types/reply_reads.test.js` (each READ by a
  handler, sent its args on the wire and given them by a call), `reply_harvested_reads.test.js`
  (each HARVESTED row, two scripts), `reply_programs.test.js` (each PROGRAM, folded into two
  scripts), `reply_rendering.test.js` (each kind of slot tag: static, a List, a term, an actor, a
  union, a nullable, anything, several forwarded; in a handler, a function, a class's function, a
  lambda, a guard and its fall-through, a tail, a named field). 336 green on js, erlang, rust and
  browser.
- **Removed:** `reply_shape_matrix`, `typing_pass_matrix`, `reply_shape_runs`,
  `scripts/reply_shape_report.mjs`, `report:shapes`; memory/testing.md's matrix line and its
  `report:shapes` cache check. The note's coverage section says where each stage lives.

### Probed

The branch changes no compiler code (`src/` differs by one comment), so `main` and the branch
compile every shape alike; the probe is the branch's own cases, run on each target.

| Shapes | main | branch: js | erlang | rust | browser |
|---|---|---|---|---|---|
| Each READ, by a handler, on the wire and by a call | same compiler | green | green | green | green |
| Each HARVESTED row | same compiler | green | green | green | green |
| Each PROGRAM (a guard, a write, a cell, a class, anything) | same compiler | green | green | green | green |
| Each slot tag in a handler, a function, a class's function, a lambda, a guard and its fall-through, a tail, a named field | same compiler | green | green | green | green |
| Every shape to the tree, its refusals by rule (`front`) | same compiler | 3,182 green | n/a | n/a | n/a |

Not probed: nothing beyond these; no shape's compile result changes.
