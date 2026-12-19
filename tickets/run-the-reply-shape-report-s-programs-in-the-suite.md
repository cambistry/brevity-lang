---
created: 2026-12-15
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

What the first cut showed (2026-12-18), still to settle here:
- `a call of a lambda replying its rest param` and its braced form, named and bound, are written
  refused (`SEVERAL`, `refusal`) and compile on `main`: the rows or the compiler is wrong.
- On rust, the recursive `span` read ("replies several values, which has no generation") fails
  its places; every target fails the braced lambda's place on `w()` (Integer, Integer into one
  value). Under C these stay in the report until they pass.

The first cut is committed `WIP` on the branch: `__tests__/types/reply_shape_runs.test.js`, one
actor per place. Next: refold it per read, take in only the rows green on every target (by the
report's run), run each target one at a time, watching `rust/cache`.
