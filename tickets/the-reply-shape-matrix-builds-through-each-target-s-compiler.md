---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-reply-shape-matrix-builds-through-each-target-s-compiler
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

## Re-scoped (2026-12-09): phase 0 of `notes/typed-tree-2026-12-09.md`

Supersedes a first pass (one actor for all, a test). That branch is gone; the matrix on `main`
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

## Decision (2026-12-10, the user's): run the report again

Claude Code stopped the first erlang report run because the machine was low on memory; the user
said to run it again. The cause, fixed: every build loaded a new module into one erlang VM, never
unloaded. The report takes a fresh VM for each place, after a shape that hangs, and for the
programs, and blames the row running when a VM dies.

## Done

On `t/the-reply-shape-matrix-builds-through-each-target-s-compiler`:
- `__tests__/types/reply_shapes.js`: the matrix, shared. Each read's reply written once, in wire
  form (`re`, `ty`): one value is itself, several values or names a bracketed tuple
  (notes/opre-one-slot-tuple-2026-12-09.md); the named form holds it in its field. Places: handler, private, class, braced lambda, lambda (the five the compile
  test runs, `tested`), and a braced lambda's body, guard, capture, an instance's function.
  `HARVESTED` (40 reads), `PROGRAMS` (17) and `UNHARVESTED` (96 tickets, with why) from To Do,
  Exterminate and Inbox; only exact wanted replies.
- `__tests__/types/reply_shape_matrix.test.js`: compile-only over the tested places, 815 cases, as
  on `main`; green on js, erlang, rust and browser (3260).
- `scripts/reply_shape_report.mjs`, `npm run report:shapes -- [target…] [--json f] [--against f]
  [--all]`: compiles each row, builds one actor a place (halving a place that doesn't build until
  each breaking shape is named; a half holds only its own shapes' declarations), sends each shape
  once, matches the exact reply; prints each failing row with its ticket, a summary per target and
  failures grouped by cause (a build's compiler message, `file:line` dropped); `--against` lists
  rows worse or better. Exits 0.

### Baseline (2026-12-10, on `main` eebf88e0)

| Target | Pass of 3158 | The 1418 written rows failing | Harvested rows failing (of 1740) | Time |
|---|---|---|---|---|
| js | 2690 | 18 | 450 | 32 s |
| erlang | 2515 | 6 | 637 | 841 s |
| rust | 1879 | 27 | 1252 | 930 s |
| browser | 2697 | 11 | 450 | 25 s |

The written rows fail as before the harvest on js, erlang and rust: none worse, none better
against that run. Largest causes:
- rust: wrong replies (284); raises at run time (278: a callback field's call, a private function
  passed by name to an instance, a named arg to a lambda given to a function, a term as a rest
  param's last arg); `borrow of moved value` (132, a local function called twice or recursively);
  `mismatched types` (116); `no field positional` (119, a lambda's rest param); `if and else have
  incompatible types` (71); `can't capture dynamic environment` (44, a recursive local function
  passed by reference); `duplicate definitions with name call_fn` (39).
- erlang: wrong replies (218); raises (97); no reply (73: a lambda passed to an instance that calls
  it back, a recursive local function replying several values); builds refused by `erlc`.
- every target: `'c' was bound with no type` (44, a rebound actor name); `'n' needs a type` (44, a
  destructured slot of a function field's call); compiles where refused is wanted (28, a call of a
  lambda replying its rest param: a rest param is a tuple of several values, taken as one).

Each failing harvested row names its ticket in the report; checked against those tickets that each
failure is the compiler's (a target the ticket names, the same row passing on another target), not
the probe's.

### Probed

No compiler or target code changed: the branch is tests and a script. The report's rows are the
probe: every shape in all nine places, five forms, on js, erlang, rust and browser, built and run,
`ty` matched. `main` beside the branch is the baseline above (the branch adds rows; the compiler is
`main`'s).

| Shapes | main | branch |
|---|---|---|
| compile matrix, 815, js / erlang / rust / browser | green | green |
| report, 3158 rows a target | — | the baseline above |

Not probed: opre (no opre rows yet).

Test command (test-only branch): `node --experimental-vm-modules --disable-warning=ExperimentalWarning node_modules/.bin/jest --no-coverage --selectProjects js erlang rust browser --testPathPattern=__tests__/types/reply_shape`

## Sent back from review (2026-12-10)

**The matrix's replies aren't Opre.** `notes/opre-one-slot-tuple-2026-12-09.md`: a one-slot tuple
is its value, at every level; `[<single value>]` as a tuple is invalid Opre. In
`__tests__/types/reply_shapes.js` 79 of the 97 written replies bracket a one-slot tuple, and
`onWire` collapses only the outer bracket, only when matching. The written form must be the wire
form, not a tuple a helper converts.

| Row | Branch | Wanted |
|---|---|---|
| a literal | `re: [1], ty: ['Integer']` | `re: 1, ty: 'Integer'` |
| a map | `re: [[2, 3]], ty: [['%t', 'List', ['Integer']]]` | `re: [2, 3], ty: ['%t', 'List', ['Integer']]` |
| a term held by anything | `re: [[{ key: 'k' }]], ty: [':Entry']` | `re: [{ key: 'k' }], ty: ':Entry'` |
| line 337 | `re: [[0, { n: 1 }]], ty: [':Qn']` | as its ticket states it, `re: [0, { n: 1 }]` (the branch re-bracketed it) |

Already right, and kept: several values (`re: [5, 'x']`), names only (`re: [{ x: 5 }]`), and a
List tag's element list (`['%t', 'List', ['Integer']]`, the note's encoding).

(`main` has no reply matrix: it compiles only, so there is nothing to compare there.)

What held up: the compile test is 815 cases, as on `main`; the js report, rerun in a scratch
worktree, gives the stated 2690 of 3158; the sampled js failures are the compiler's, not the
probe's (`a param of anything | bound | guard` raises on valid source).

**Why nothing refused them.** The rows are expectations in a JS module: no Opre reader ever sees
them. The reply that arrives goes through the runner's reader; the written one only through
`onWire`, which brackets nothing and refuses nothing, and so rewrote an invalid form into a valid
one before comparing. That is silent acceptance (memory/compiler.md). The runtimes' reader already
refuses each of these: `_bv_wire_in` (src/codegen/javascript/runtime/wire.js:260) returns null for
`{ re: [1], ty: ['Integer'] }`, `{ re: [[2, 3]], ty: [['%t', 'List', ['Integer']]] }` and
`{ re: [[{ key: 'k' }]], ty: [':Entry'] }`, and takes `{ re: 1, ty: 'Integer' }`,
`{ re: [2, 3], ty: ['%t', 'List', ['Integer']] }`, `{ re: [5, 'x'], ty: [...] }` and
`{ re: [{ x: 5 }], ty: [...] }`.

Before readying again:
0. The matrix refuses an invalid written reply: each row's `re`/`ty` (and the named form's
   `wanted`) goes through `_bv_wire_in` as the module loads, and one it refuses throws, naming
   the row, before anything is built. Written first, so step 1's rewrite is checked by it.
1. Write every `re` and `ty` in `READS`, `HARVESTED` and `PROGRAMS` in wire form, at every level:
   a one-slot tuple is its value; several values and names-only stay bracketed.
2. Drop `onWire`; match a row's reply as written. The named form's `wanted` wraps the row's wire
   value (`{ k: re }`); the `tuple` / `re[0]` split goes, since the wire value is what the field
   holds.
3. Drop "written as its tuple" from the code's comments, and from this ticket's Done when it's
   rewritten.
4. Rerun the report on all four targets and record the new baseline. The counts shouldn't move,
   since matching was already in wire form; a change is a rewriting mistake.

## Decision (2026-12-10, the user's): derived `ty` and the adapted rows

- **Derived `ty`: keep rule-derived.** A row whose `ty` follows from a language rule (the literal's
  type, the declared type) stays; its `note` says which. A row whose wanted is a target's current
  reply, its ticket stating none, goes to `UNHARVESTED`: `tupleLast`
  (`rust-a-lambda-s-own-rest-param-doesn-t-build`), and both rows of
  `an-own-function-as-a-class-s-construction-arg`. The rows whose ticket says "js and erlang reply
  N; want: it runs on rust" keep N: the ticket states it as wanted.
- **Adapted callback rows: unharvested** until the report can build a caller's address
  (`a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value`,
  `an-instance-s-function-relays-a-callback-s-reply`).
- (The nit) A several-values read wanted refused names its error by form: a named field "and this
  takes one value", an untyped bind "'v' needs a type".

## Blocked (2026-12-10): set aside for `a-one-slot-tuple-is-its-value-inside-each-runtime`

The user asked for that ticket first, ASAP. Not a question: resume when it's done.

Done for the send-back, on the branch (`WIP:` commit): every `re`/`ty` in wire form (86 collapsed;
the 10 bracketed are several values or names only), `onWire` gone, `wanted` holds the wire value in
the named field; the decisions above applied (40 reads, 17 programs, 96 unharvested); the compile
matrix green on js, erlang, rust and browser (3260). Js report: 2686 of 3122.

Next: the four-target report run (`--against` the last run, saved in the scratchpad as
`all2.json`/`all2.out`; rerun if lost): expect no row worse, only the moved rows gone; rewrite the
Baseline with its counts; `review.mjs` with the test-only command in Done. Note: that ticket
changes the runtimes' one-slot handling, so rerun the report after it lands.
