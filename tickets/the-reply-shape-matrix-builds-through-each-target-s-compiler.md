---
created: 2026-12-09
---
# The reply-shape matrix builds through each target's compiler

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09).

Today: `__tests__/types/reply_shape_matrix.test.js` compiles each shape with `compileSource`, which
stops at Brevity's codegen. On erlang that misses what `erlc` refuses (an unbound variable), on
rust what `cargo` refuses, and on js a name the generated code reads but never binds (it fails only
as it runs). That ticket's review probe, which sent the shapes through `compileActor`, found 40
shapes the matrix passed and `erlc` refused (a lambda capturing a class-typed param or a rest
param), and a rust build failure in a lambda capturing a rest param. All of those are fixed there.

Want: the matrix catches those too.
- Erlang: each shape through `compileActor` (`erlc` and load). 815 shapes took about a minute in
  the probe; cheaper if the shapes of one place share a module.
- Rust: one `cargo` build per shape is over an hour. Folding the shapes into a few actors (each
  shape's function named apart, the shared declarations once) would make it a few builds.
- Js: a name read and never bound shows only when the code runs; running each shape once (one
  call of `f_shape` with its params given) would catch it on js and browser.

Decide which of these the suite should pay for, against its run time.

## Decision (2026-12-09, a default)

Every shape that compiles goes into one actor (a class's place into one class in it), each shape
its own function with a public handler calling it: one build a target (`compileActor`: `erlc`,
`cargo`), and each shape run once, its reply checked to carry no exception. The per-shape codegen
tests stay: they name the shape that broke, and check the refusals' messages.

## Blocked (2026-12-09)

Waits on tickets, each a bug the built and run matrix finds (it's red without them):
- `a-function-value-passed-to-a-class-s-function-errors` (js, erlang; 5 shapes)
- `erlang-a-lambda-local-reading-an-instance-s-field-replies-null` (10)
- `erlang-an-untyped-bind-of-an-anything-param-sends-it-as` (6)
- `rust-reply-shapes-that-don-t-build` (four; no place's actor builds)
- `a-lambda-local-replying-a-captured-list-or-calling-a-captured-actor` (js and browser, a
  captured List replied bare: 3)

Done, on `t/the-reply-shape-matrix-builds-through-each-target-s-compiler` (`WIP:` commit):
- `__tests__/types/reply_shape_matrix.test.js`: each read has its runner's args (`arg`) and its
  reply (`re`, `ty`). Every shape that compiles goes into one actor a place (`placeSource`; the
  class's in `K`, held as `k`), each its own `f_N` with a handler `r_N` calling it; one describe a
  place builds it (`createActor`) and sends each `r_N` once, matching the exact reply. One actor for
  all 815 ran out of memory on js: each failure's stack carries the whole module as a `data:` URL.
  Per place it builds in about half a second on js and runs 2 to 3 ms a shape.
- Fixed: a call's arg check took an unbraced lambda's body for the arg (`() -> 1` refused as
  `Integer`): `extractCallArgs` (src/validate.js) unwraps a dot call's arg holder once, by its
  `positional`, not by `.expr`. Filed the gap behind it:
  `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` (To Do).
- Fixed: js, a forwarded reply of named fields holding a List made `(_s) => { "k": … }`, a block,
  not an object (a syntax error): `genReBody` parenthesizes it.
- Js and browser: 1602 of 1610 pass; erlang 783 of 815 alone-checked (the class's other failures
  are a cascade); rust builds no place.

Next, once they land: rebase onto `main`, run the matrix on js, erlang, rust and browser, expect
green; add a test that an unbraced lambda passes as an arg (src/validate.js) and that a named List
reply forwards on js (or name the matrix rows that cover them); probe; full suite; `review.mjs`.

## Re-scoped (2026-12-09): phase 0 of `notes/typed-tree-2026-12-09.md`

Supersedes the Decision and Blocked sections above. Its branch is gone; the matrix on `main`
(`__tests__/types/reply_shape_matrix.test.js`: reads, holders, forms, places) compiles only.

Want: the matrix is the specification and the regression net (the note, decision 9).
1. **Each read's reply is written once,** `re` and `ty`: what the language replies, not what a
   target does today. It doesn't depend on the place, so each place, form and holder reuses it.
2. **Places as an axis,** at least: a handler, a private function, a class's function, a lambda
   braced and unbraced (its value, bound), bound untyped, bound typed, guarded
   (`if … { return … }`), captured by a lambda, passed to an instance's function.
3. **Built and run on every target** (js, erlang, rust, browser): one actor a place, each shape its
   own function with a handler calling it, each sent once and its exact reply matched (the
   Decision above, kept).
4. **Rows harvested** from the open tickets' wanted replies (To Do, Exterminate, Inbox): each
   ticket's case a row, the ticket named beside it.

## Decision (2026-12-09, the user's): a report until it's green

The matrix fails many rows until phases 2 and 3 land, and a failing test can't land, nor can a row
be withheld because it fails (memory/testing.md). So it lands as a report, not a test:
- A script (`scripts/`, run by an npm script) builds and runs each row on every target and prints
  each row's result per target: pass, or what it replied against what's written. It exits 0 either
  way; it's a measurement, not a gate. Nothing in it skips or hides a row.
- Its summary (rows passing per target, failures grouped by cause) is what each typed-tree ticket
  reads before and after: a ticket leaves no row worse than it found it, and names the rows it
  turned green.
- When every row passes on every target, it becomes a jest test, run in the suite: the ticket that
  turns the last row green makes it one.
- The compile-only matrix test on `main` stays a test meanwhile (it's green).

## Decision (2026-12-09, the user's): harvest only exact wanted replies

A row is harvested only from a ticket that states its wanted reply exactly. The report's summary
lists the tickets left unharvested, by slug.

## Blocked (2026-12-10): a report run stopped for memory

Waits on the user: Claude Code stopped the erlang report run because the machine was low on
memory, and a stopped run is restarted only when the user says so. Run it again, or say to:
`npm run report:shapes -- erlang`, then all four (`npm run report:shapes -- --json <file>`).

Likely cause, fixed since, not yet run: every build loaded a new module into one erlang VM, never
unloaded, and the harvest doubled the rows (1418 to 3158). Some harvested shape also kills or hangs
the VM (an EPIPE ended the first run; the second crawled at 60 s event waits). The report now takes
a fresh VM for each place, after a shape that hangs, and for the programs, and blames the row
running when a VM dies.

Done, on `t/the-reply-shape-matrix-builds-through-each-target-s-compiler` (`WIP:` commits):
- `__tests__/types/reply_shapes.js`: the matrix, shared. Each read's reply written once, as its
  tuple (`re`, `ty`); `wanted` collapses a one-slot tuple as the wire does
  (notes/opre-one-slot-tuple-2026-12-09.md) and nests a `tuple` read whole in the named form (the
  rest-param table). Places: handler, private, class, braced lambda, lambda (the five the compile
  test runs, `tested`), and a braced lambda's body, guard, capture, an instance's function.
  `HARVESTED` (41 reads), `PROGRAMS` (22) and `UNHARVESTED` (92 tickets, with why) from To Do,
  Exterminate and Inbox; only exact wanted replies (the decision above).
- `__tests__/types/reply_shape_matrix.test.js`: compile-only over the tested places, 815 cases,
  as on `main`, green on js.
- `scripts/reply_shape_report.mjs`, `npm run report:shapes -- [target…] [--json f] [--against f]
  [--all]`: compiles each row, builds one actor a place (halving a place that doesn't build until
  each breaking shape is named), sends each shape once, matches the exact reply; prints each failing
  row, a summary per target and failures grouped by cause; `--against` lists rows worse or better.
  Exits 0.
- Measured before the harvest: js 1400 of 1418, erlang 1412 of 1418, rust 1391 of 1418 (144 s).
  With it: js 2690 of 3158 (32 s). Browser not yet run.

Next: run the report on all four targets (after the user's go), check each new erlang/rust/browser
failure is the compiler's and not the probe's, write the baseline summary here, the `### Probed`
table (no compiler code changes: the report's own rows stand for it), the matrix test on js, erlang,
rust and browser, then `review.mjs` with that test-only command.
