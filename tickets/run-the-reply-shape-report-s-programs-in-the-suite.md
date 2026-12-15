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
