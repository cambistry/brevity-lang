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
  form (`re`, `ty`): one value is itself, named values alone their object, other tuples a list,
  `ty` reducing `[T]` to `T` (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md); the named
  form holds it in its field. A written reply the runtimes refuse (`_bv_malformed`) throws as the
  module loads, naming its row. Places: handler, private, class, braced lambda, lambda (the five the compile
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

### Baseline (2026-12-12, on `main` c8dc1d7a, the one-slot ticket landed)

| Target | Pass of 3122 | Time |
|---|---|---|
| js | 2758 | 35 s |
| erlang | 2166 | 414 s |
| rust | 1583 | 2023 s |
| browser | 2768 | 29 s |

Against a run of the same rows on the one-slot ticket's branch before it landed: no row worse,
none better, on every target. Largest causes:
- rust: `no field positional on type Value` (693, a lambda's rest param and what shares its
  program); `can't capture dynamic environment in a fn item` (278, a recursive local function
  passed by reference); wrong replies (129); raises (101); `if and else have incompatible types`
  (55); `borrow of moved value` (45).
- erlang: `syntax error before: '('` (324, `get(...)()`); wrong replies (161); `variable 'R' is
  unbound` (156) and `'High'` (64), lambda captures; raises (84).
- js and browser: wrong replies (179, 183); raises (63, 49).
- every target: `'n' needs a type` (44, a destructured slot of a function field's call);
  `'c' was bound with no type` (44, a rebound actor name); compiles where refused is wanted (28, a
  call of a lambda replying its rest param).

A build's errors are put on its shapes by line; a build whose errors can't all be placed (in the
code the shapes share) is halved until each breaking shape is found, so a row fails for its own
cause.

### Probed

No compiler or target code changed: the branch is tests and a script. The report's rows are the
probe: every shape in all nine places, five forms, on js, erlang, rust and browser, built and run,
`ty` matched. `main` beside the branch is the baseline above (the branch adds rows; the compiler is
`main`'s).

| Shapes | main | branch |
|---|---|---|
| compile matrix, 815, js / erlang / rust / browser | green | green |
| report, 3122 rows a target | — | the baseline above |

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

## Sent back from review (2026-12-12)

The forms are right against `notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md`: every
reply in wire form, names only a bare object, a List of one its element, no bracketed one-slot
form at any level; the 2026-12-10 send-back's steps and the user's decisions are applied. Sent
back for what follows.

**Ticket slugs on `main` (the user's decision, 2026-12-12).** The branch commits 153 slugs into
`__tests__/types/reply_shapes.js`: a `ticket:` on 57 harvested rows and programs, printed beside a
failing row, and `UNHARVESTED`, 96 tickets with why. Tickets live on `kanban` and aren't durable
here; `UNHARVESTED` is a snapshot of the board on `main`. Nothing else on `main` names a ticket.
This supersedes item 4's "the ticket named beside it" and the harvest decision's "the report's
summary lists the tickets left unharvested, by slug".

**The `op` rules aren't exercised.** The report sends each shape's runner as a bare name
(`{ id, op: 'r_N', from }`) and the runner passes the shape's args in Brevity
(`@r_N = { return @f_N(5, "x") }`), so no arg ever crosses the wire. The rules to verify, from the
2026-12-11 note:
- an op's args are always an array, one arg included: `f(5)` is `op: [[5], "f"]`;
- `ty` collapses `[T]` to `T` at every level, though the arg tuple it describes doesn't:
  `ty: "Integer"`, `{ k: "Integer" }` for `f(k: 1)`, `["%t", "List", "Integer"]` for `f([7])`.

Checked on `main` (c8dc1d7a) with `_bv_malformed`:

| Message | Reader |
|---|---|
| `op: [[5], "f"], ty: "Integer"` | ok |
| `op: [5, "f"], ty: "Integer"` | malformed |
| `op: [[5], "f"], ty: ["Integer"]` | malformed |
| `op: [[{ k: 1 }], "f"], ty: [{ k: "Integer" }]` | malformed |
| `op: [[7], "f"], ty: ["%t", "List", "Integer"]` | ok |
| `op: [[7], "f"], ty: ["%t", "List", ["Integer"]]` | **ok: should be malformed** (an inner `[T]` not reduced) |
| `op: "f"` / `op: [[], "f"]` | ok / malformed |

Before readying again:
1. Rows name what they are, not where they came from: a descriptive name, and the note the wanted
   reply rests on where there is one. The `ticket:` field goes, from rows and programs.
2. A harvested ticket names its rows (in its `.kanban` file, a line with the row names), so the
   link from a ticket to its rows lives with the ticket and goes with it.
3. `UNHARVESTED` moves to this ticket as its harvest log, off `main`.
4. The report prints row names only; no slug in its output or summary.
5. Each shape with args is also sent its args on the wire: `op: [[…args], "f_N"]` with its `ty`,
   written in wire form beside the row (`arg` in Brevity stays for the runner) and checked by
   `_bv_malformed` as the module loads, the reply matched as now. Rows cover a lone positional, two
   positionals, a names-only arg, a List of one (`ty: ["%t", "List", "Integer"]`) and none.
6. The load check refuses an inner `[T]` in `ty` (op and re), as the note's "at every level"
   says: by `_bv_malformed` once the reader refuses it (filed on its own), else by the matrix.
7. `a param of an actor`: its `ty` written exactly, not `ANY` (only the address varies).
8. The stale comment at `reply_shapes.js:222` (`[{ k: [5, 'x'] }]`) gives the named form as the
   code builds it, `{ k: [5, 'x'] }`.
9. Rerun the report on all four targets and record the baseline.

## Harvest log (2026-12-12)

The tickets read and not harvested, with why (moved off `main`; a harvested ticket names its rows in its own file, under `## Reply-shape rows`):

Wanted taken from a target, or a callback the report can't build:
- `rust-a-lambda-s-own-rest-param-doesn-t-build`: `tupleLast` only: its wanted is erlang's reply ('replies it' leaves a tuple given last open); the other cases are harvested
- `an-own-function-as-a-class-s-construction-arg`: wanted is js's reply; the ticket leaves how to decide
- `a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value`: its callback is a caller's address (`#<caller:cb>`), which the report can't build
- `an-instance-s-function-relays-a-callback-s-reply`: its callback is a caller's address (`#<caller:cb>`), which the report can't build

Exterminate:
- `a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error`: no exact reply stated ('each is typed, or refused'); its guarded/both cases are harvested from the nullable-actor ticket
- `a-destructured-name-in-an-if-value-is-checked`: compile error wanted
- `a-call-of-several-values-taken-as-one-says-no-type`: compile error message wanted
- `rust-a-map-s-braced-function-ending-in-return-doesn-t-build`: no exact reply stated

To Do:
- `typed-tree-js-codegen-reads-ty`: compiler structure
- `typed-tree-erlang-codegen-reads-ty`: compiler structure
- `typed-tree-rust-codegen-reads-ty`: compiler structure
- `typed-tree-each-target-s-values-describe-themselves`: investigation
- `opre-scalars-travel-untagged`: wire design
- `one-answer-to-what-a-call-replies`: no exact reply stated (cases refused; 'tests: runtime' without values); one wanted compile error
- `a-function-value-in-a-list-can-t-be-typed-or-called`: reply 5 stated, but the program doesn't parse and its form is to be settled
- `the-receiver-lookups-still-matching-one-type`: compiler structure; no cases
- `a-private-function-s-rest-param-refuses-named-args`: no exact reply stated ('replies it')
- `a-rest-param-after-another-param`: open: what the rest holds
- `change-opre-from-to-fr`: wire design
- `a-tuple-alone-in-a-call-s-parens-is-its-args`: no value stated ('reply alike')
- `narrowing-anything-to-a-type-its-value-isn-t`: design: undecided
- `a-lambda-passed-as-an-arg-is-not-checked-against-its-param`: compile error wanted
- `build-board-in-rust-and-profile-for-speed`: board
- `a-workstation-should-have-one-handle-for-all-windows-and`: board
- `global-terms`: design
- `mouseover-color`: board
- `a-positional-destructure-of-an-instance-s-mixed-reply`: no exact reply stated
- `a-call-through-a-function-typed-name-types-its-bind`: no exact reply stated
- `a-formal-map-of-workflow-rather-than-prose`: workflow
- `merge-trouble-isn-t-blocked`: board
- `lower-scalar-type-to-json-opre-on-the-wire`: wire design
- `map-type-package`: design
- `a-subscribed-function-publishes-only-a-changed-value`: design
- `model-client-hub-sync-in-a-test-suite`: test suite design; no exact reply
- `a-merge-of-known-shapes-compiles-to-slots`: codegen; replies unchanged
- `decide-what-a-refused-one-way-write-does`: design
- `should-be-a-way-to-assign-a-ticket-to-another-workstation`: board
- `an-entry-key-takes-any-structure`: design
- `a-file-of-a-type-answers-the-type-s-views`: design; no exact reply
- `investigate-where-a-turn-opens-on-each-target`: investigation
- `a-declining-clause-tries-a-later-clause-that-takes-some-of-its-types`: no exact reply stated
- `design-a-range-literal`: design
- `a-file-s-actor-should-be-released-when-nothing-watches-it`: runtime lifecycle
- `any-actor-should-be-deallocated-when-it-has-no-references`: runtime lifecycle
- `js-calls-a-lambda-directly`: performance
- `design-a-rigorous-exception-handling`: design
- `one-bv-board-serves-another-project-s-kanban`: board
- `investigate-board-usage-for-open-source-distributed-dev`: board
- `an-anonymous-shape-held-in-a-name-compiles-to-slots`: codegen; replies unchanged
- `opre-call-context-decide-the-mechanism-behind-call-scoped`: design
- `pre-optimized-compiler-testing`: design
- `design-a-view-type-passed-to-a-parameter`: design
- `a-dir-keyed-by-a-type-over-its-filenames`: design
- `investigate-use-from`: design

Inbox:
- `rust-a-writer-lambda-ending-in-a-statement-if-is-refused`: no exact reply stated (not run)
- `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx`: no shape reaches it yet
- `a-dependency-s-function-replying-a-call-has-no-inferred-reply`: needs a dependency; no exact reply
- `investigate-global-term`: design
- `a-bind-of-a-reply-of-several-values-takes-its-shape`: design question
- `a-destructure-of-an-optional-shape-field-drops-the-reply-s-ty`: no exact reply stated
- `a-file-binding-takes-its-value-s-type`: no exact reply stated
- `a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse`: parse; no exact reply stated
- `a-list-spreads-into-tuple-slots`: tuple value stated, not a reply; else compile errors
- `a-tuple-pattern-in-a-param`: design, decided: nothing to build
- `an-anything-replied-through-a-function-stays-an-anything`: no exact reply stated
- `an-untyped-bind-of-anything-is-tagged-only-on-rust`: ty stated ([{ r: 'Text' }]), the value not
- `fix-a-file-binding-written-in-an-if-block-is-refused`: File write; no reply
- `a-function-that-reads-nothing-subscribable-refuses-sub`: subscription behaviour; compile error
- `an-untagged-call-is-split-by-the-receiver-s-own-params`: design question
- `investigate-constants-and-at-in-a-type-s-block`: design
- `the-scripts-run-a-test-only-branch-s-own-tests`: board
- `what-a-write-to-a-part-or-another-actor-evaluates-to`: design
- `what-to-call-the-object-type`: design
- `drop-the-board-s-inferable-local-types-and-test-a-sub-handler-s`: board; no exact reply
- `generic-types-and-classes`: design
- `grapheme-text-as-a-view-type-over-text`: design
- `a-grant-reaches-a-callee-known-by-value-or-by-its-document`: grants; no exact reply
- `design-does-a-write-to-a-granted-cell-wait-for-its-ack`: design
- `design-where-the-read-only-sigil-stands-and-where-it-goes`: design
- `test-the-rest-of-granted-ref-params`: tests listed without replies; compile errors
- `the-bv-board-s-print-ends-1-when-it-can-t-read`: board
- `a-dir-entry-is-held-as-its-file`: no exact reply stated
- `a-list-of-integer-literals-fits-a-list-of-decimal`: design question
- `a-local-ref-granted-beyond-its-body-gets-an-address`: design
- `auto-working-tree-cleanup-for-old-branches`: board
- `design-a-fire-and-forget-write-to-an-entry`: design
- `design-ref-params-in-service-documents`: design
- `design-self-inside-a-tuple-type`: design
- `enforce-that-main-is-landed-only-through-land-mjs`: workflow
- `return-types-on-lineal-bodies`: design
- `support-second-param-list-reading-of-op-re-ty-structured`: design
- `use-remotes-to-inject-a-service-rather-than-inline-coercion`: test style
- `as-in-a-construction-arg-tests-should-tell-rendering-apart`: test quality; no exact reply
- `check-for-file-names-that-use-structure-rather-than-object`: test file names
- `design-a-remote-caller-s-actor-for-a-param-typed-as-a-class`: design
- `some-idea-i-had-while-driving-about-subscription-vs`: design
