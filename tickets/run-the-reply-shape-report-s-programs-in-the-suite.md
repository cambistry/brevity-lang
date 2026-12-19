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

## Blocked

Questions for the user (2026-12-18). A first cut is on the branch: `__tests__/types/reply_shape_runs.test.js`,
one actor per place (`actorSource`, as the report builds), each shape an `it` sending its runner
(and its args on the wire), each program an `it`; the refused shapes a compile test each.

What it showed, compiled per place on js, erlang and rust (with
`a-rebound-actor-name-is-an-internal-error`'s fix; without it, on `main`, no place compiles on
any target: "internal: 'c' was bound with no type"):

- **A row that doesn't compile fails its whole place.** Rust: one read ("recursive function
  'span' replies several values, which has no generation") fails 9 of the 10 places, about 1,600
  rows. Every target: one fails the braced lambda's place ("'w()' replies Integer, Integer, and
  this takes one value"). The report splits a failed build and builds again; a jest file can't
  without the in-file wrappers memory/testing.md rules out. An actor per row is about 1,800 rust
  builds.
- **Time.** On js alone the file took 644 s (a spawn per `it`; one actor per place shared across
  its `it`s would cut that). Erlang and rust are slower.
- **Red rows block the queue.** The ticket keeps a failing row red. `review.mjs` and `land.mjs`
  ready and land only on a green suite: landed red, every ticket after it is blocked until every
  row passes on every target, three of the programs not compiling on rust among them.
- **Refused rows that compile.** `a call of a lambda replying its rest param` and its braced
  form, named and bound, are written refused (`SEVERAL`, `refusal`), and compile on `main`: the
  rows or the compiler is wrong.

Options:
- **A.** Land it red, the queue's readying and landing taking this file's failures as known
  (a list the scripts read, shrinking as rows pass). Against memory/testing.md "never hide a
  failure" only if the list is a skip; it isn't one if each entry is still run and reported.
- **B.** Fold differently: an actor per read (40 builds a target, each read's places in one), so
  one read's compile error fails only that read's rows; the suite still red until they pass.
- **C.** Keep the report as the measure; move each row into the suite as it goes green on every
  target (the file grows with the fixes).

Leaning C: the suite stays green, every row in it holds, and each fix that turns a row green adds
it. B as its fold, to keep the builds few.

Done: the first cut, committed `WIP` on the branch. Next: per the answer, refold and run each
target, one at a time, watching `rust/cache`.
