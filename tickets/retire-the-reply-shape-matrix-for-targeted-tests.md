---
created: 2026-12-19
depends_on: one-answer-to-what-a-call-replies, the-receiver-lookups-still-matching-one-type, the-front-end-types-once, the-lowered-tree-carries-each-slot-s-wire-tag, the-lowered-tree-names-each-function-value-s-arm, a-closure-construction-is-one-node
assigned: Chriss-Mac-mini
---
# Retire the reply-shape matrix for targeted tests

The user, deciding `run-the-reply-shape-report-s-programs-in-the-suite` (2026-12-19): the matrix
test system is a transitional mechanism, helping get over the large refactor. Take a pass soon to
remove most of it in favour of targeted tests on the edges subject to regression.

In scope: `__tests__/types/reply_shapes.js` (`READS`, `HARVESTED`, `PROGRAMS`), the suite's matrix
tests (`reply_shape_matrix`, `typing_pass_matrix`, `reply_shape_runs`), and
`scripts/reply_shape_report.mjs` (`npm run report:shapes`).

Want: for each edge the matrix holds that is subject to regression, a targeted test beside its
neighbours (one script per describe, every target); then the matrix's rows, files and report
removed, or kept only where the user wants a sweep. Which edges count is the pass's first
question for the user.
