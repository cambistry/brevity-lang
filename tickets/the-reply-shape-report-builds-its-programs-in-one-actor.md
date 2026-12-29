---
created: 2026-12-10
---
# The reply-shape report should build its programs in one actor

Follow-up of `the-reply-shape-matrix-builds-through-each-target-s-compiler` (2026-12-10).

Today: `scripts/reply_shape_report.mjs` builds one actor for each of the 9 places (all their shapes
in it) and one for each of the 17 programs (`PROGRAMS` in `__tests__/types/reply_shapes.js`): 26
builds a target when every row builds, each a `cargo` build on rust.

Expect: the programs share an actor, as a place's shapes do, so a run is about 10 builds a target.
- Each program's declarations and handlers named apart (its `@probe` its own handler, its cells,
  classes and terms renamed where two clash), one actor for all of them.
- A program that doesn't build is named by its build's errors, as a place's shapes are, and the rest
  build without it.
- A program that hangs or kills its actor takes no other with it: the rest go to a new one.
- The report's results per program unchanged (checked `--against` a run before).
