---
created: 2026-12-19
assigned: Chriss-Mac-mini
blocked: design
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

## Blocked (2026-12-28): which edges count as subject to regression

The pass's first question, the user's (above). What the matrix holds (`__tests__/types/reply_shapes.js`):

| Axis | Count | What it is |
|---|---|---|
| `READS` | 34 | ways a value is read, each replied in each of `PLACES` (10): 340 shapes, compiled by `reply_shape_matrix`, typed by `typing_pass_matrix` |
| `HARVESTED` | 33 | reads harvested from bugs found; `reply_shape_runs` runs 8 of them (`HELD_READS`) |
| `PROGRAMS` | 16 | whole programs from bugs found; `reply_shape_runs` runs most (`HELD_PROGRAMS`) |
| `REFUSED`, `FORMS` | | the shapes refused, and the reply forms |

Options:
1. **Bugs found are the edges (leaning).** Each `HARVESTED` read and each `PROGRAMS` program
   (49), every one a regression once, becomes a targeted runtime test beside its neighbours, on
   every target. Each `READS` rule (a reply's `ty`, a slot's tag, a refusal) becomes a `front`
   test where `front` doesn't hold it. The 340-shape sweep, its three matrix tests and
   `report:shapes` go.
2. As 1, and the sweep is kept off the suite as `npm run report:shapes`, for a refactor's
   before and after.
3. Each `READS` × `PLACES` shape counts: the 340 kept as runtime cases. Close to keeping the
   matrix.

Done: nothing yet. Next: on the answer, map each row to its test file, then write the tests,
then remove what goes.
