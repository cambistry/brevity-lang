---
created: 2026-12-15
---
# opre should build an app's rust binaries in one cargo run

Follow-up of `the-suite-compiles-the-bv-board-on-every-target`.

Today: `compileBinaries` (opre/rust.mjs) builds each actor's binary in turn, swapping `src/main.rs`
in one workspace: one optimised cargo build a file. The board has 11, about 30 s each, so a change
to the generated code of every file costs `npm run test` about 6 minutes on rust (measured
2026-12-15: 338 s with cargo's dependencies built, 342 s without). A compiler change that leaves the
generated code alone costs nothing since that ticket (each binary keyed by its code,
`opre/built_from.mjs`).

Expect: the binaries to build, built in one cargo run (a `[[bin]]` per actor, or a workspace of
them), so cargo builds them in parallel; each still named on failure by its file. Measured against
the board before and after.
