---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/run-the-reply-shape-report-s-programs-in-the-suite
---
# Run the reply-shape report's programs in the suite

Found sweeping To Do and Exterminate against `main` (7be6f761), 2026-12-15: 17 tickets give their
wanted result on `main` but have no test in the suite that covers them. Most are exercised only by
`HARVESTED` and `PROGRAMS` rows of `__tests__/types/reply_shapes.js`, which only
`scripts/reply_shape_report.mjs` reads. The suite's matrix tests (`reply_shape_matrix`,
`typing_pass_matrix`) read `READS` alone, and only compile and type it.

Want: the `HARVESTED` and `PROGRAMS` rows run in the suite, built and sent messages, on every
target, each asserting its reply, so a fix the report sees is one the suite holds.
- Each script is a build (a Rust build on rust): fold the rows into a few scripts, one describe
  each (memory/testing.md), and keep the suite's time in mind.
- A row failing on a target stays red: it is that target's to-do list, never skipped.
- Then each ticket whose "Rechecked 2026-12-15" section names its missing cases can be checked
  against the rows and closed, or keep only what the rows don't cover.

## Decision (2026-12-19)

The user chose **C**: the report stays the measure; a row moves into the suite once it passes on
every target, and the suite file grows with the fixes. Folded as in B: an actor per read (each
read's places in one script), so the builds stay few. The suite stays green.

The whole mechanism is transitional: a scaffold to get over the large refactor. A pass soon is to
remove most of the matrix test system in favour of targeted tests on the edges subject to
regression (`retire-the-reply-shape-matrix-for-targeted-tests`). So keep this ticket's file lean:
no machinery beyond what moving green rows in needs.

## Done

On `t/run-the-reply-shape-report-s-programs-in-the-suite`, test only.

- `types/reply_shape_runs.test.js`: the `HARVESTED` reads and `PROGRAMS` the report passes on every
  row and every target, named in `HELD_READS` (8 reads, 536 rows) and `HELD_PROGRAMS` (9 of 17),
  run on js, erlang, rust, browser; the rest stay the report's until they pass, then their names
  go in. One actor per place, shared by its `it`s (`beforeAll`): only green rows go in, so a row
  that doesn't build can't fail its place, and the per-read fold isn't needed; about 10 builds a
  target. 545 tests a target; js 5 s (the first cut, an actor per `it`: 644 s), rust 29–43 s.
- Unit: the read. Grouped by read and place it would hold 993 rows, at 149 names to list; kept to
  the read, for a scaffold to be retired (`retire-the-reply-shape-matrix-for-targeted-tests`).
- The refused rows that compiled: the rows were wrong. `a call of a lambda replying its rest
  param` and its braced form reply one value, the args' tuple (`cd41a070`), as `a rest param`
  does: marked `tuple: true`, so named and bound aren't written refused. Not held: they don't
  build on erlang ("variable 'A' is unbound", `wa = (...a) -> a`), noted on
  `a-lambda-replying-its-rest-param-whole-is-tested` (To Do), which wants them passing.
- The report's run (2026-12-19, `main` e3078268, before the rebase): js 4407, erlang 4128, rust
  3489, browser 4449 of 4617 rows.

### Probed

Test only: the probe is the report's run on every target, and the held rows run here.

| Shape | `main` (e3078268) | branch |
|---|---|---|
| the 8 held reads, every form and place, and wire | pass, all (report) | pass, all, now tested |
| the 9 held programs | pass, all (report) | pass, all, now tested |
| the lambda rest-param reads, named and bound | compile; rows want them refused (report: fail) | rows want them replied; erlang doesn't build: not held |
| `reply_shape_matrix`, `typing_pass_matrix` | pass | pass (rows change touches only `HARVESTED`) |

## Note from review (2026-12-19, accepted)

A held name that stops matching a row (a rename in `reply_shapes.js`) drops its tests without a
failure (`.filter(…includes)`). Wanted beside it: one assertion that every `HELD_READS` /
`HELD_PROGRAMS` name finds its row.
