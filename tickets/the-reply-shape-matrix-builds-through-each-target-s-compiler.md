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
  form (`re`, `ty`; notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md): one value is itself,
  names only a bare object, a List of one its element, other tuples a list, `ty` reducing `[T]` to
  `T` at every level; the named form holds it in its field. A read with args has its message
  beside it, `wire: { args, ty }`, sent as `op: [args, "f_N"]`; a read of no args sends the bare
  name. As the module loads, each written reply and each message goes through `_bv_malformed`
  and a check that no `ty` holds an unreduced `[T]` (a List tag's element included); one refused
  throws, naming its row. Rows name what they are, and their note the rule the wanted reply rests
  on; no row names a ticket. Places: handler, private, class, braced lambda, lambda (the five the
  compile test runs, `tested`), and a braced lambda's body, guard, capture, an instance's
  function. `HARVESTED` (40 reads) and `PROGRAMS` (17), from To Do, Exterminate and Inbox; only
  exact wanted replies.
- `__tests__/types/reply_shape_matrix.test.js`: compile-only over the tested places, 890 cases (`main`'s 815 and the three new reads), as
  on `main`; green on js, erlang, rust and browser.
- `scripts/reply_shape_report.mjs`, `npm run report:shapes -- [target…] [--json f] [--against f]
  [--all]`: compiles each row, builds one actor a place, sends each shape its runner and, where it
  has a message, its message on the wire (its own row, `… | on the wire`), matches the exact
  reply; prints each failing row by name, a summary per target and failures grouped by cause (a
  build's compiler message, `file:line` dropped); `--against` lists rows worse or better. Exits 0.
- A build that fails puts its errors on the shapes whose lines hold them, then builds those
  shapes again on their own, halving until each failing shape fails in a build of its own. Before
  this, a shape could fail for a neighbour's error in a shared build: 363 erlang rows and 343 rust
  rows of the earlier baseline failed for no cause of their own.
- Each harvested ticket names its rows in a `## Reply-shape rows` section (32 tickets, on
  `kanban`); the 96 unharvested are this ticket's harvest log, below.

Filed from it:
- `the-reader-takes-an-unreduced-inner-ty` (Exterminate): `_bv_malformed` takes
  `ty: ["%t", "List", ["Integer"]]`; the matrix refuses it meanwhile.
- `js-a-guard-s-forwarded-reply-goes-untyped-when-its-handler-is-called-on-the-wire`
  (Exterminate): on js and browser, a guard's union forward and a bound reply of several values
  come back with no `ty` when the shape is called on the wire.

### Baseline (2026-12-12, on `main` c8dc1d7a)

4207 rows a target: 3122 as before, the new reads, and 1085 rows on the wire.

| Target | Pass of 4207 | Time |
|---|---|---|
| js | 3769 | 40 s |
| browser | 3791 | 28 s |
| erlang | 3529 | 1356 s |
| rust | 2767 | 3260 s |

Against the earlier baseline's 3122 rows: none worse on any target; better on erlang (363) and
rust (343), all from the blame fix. Largest causes:
- rust: wrong replies (319); raises (278); `borrow of moved value` (234); `mismatched types`
  (155); `can't capture dynamic environment in a fn item` (78); `if and else have incompatible
  types` (70); `no field positional` (88); recursive `span` replying several values (50).
- erlang: wrong replies (187); `variable 'Xs' is unbound` (109) and `'A'` (26), a rest
  param; raises (94); no reply (94, a callback lambda and `span` hang); `syntax error before:
  '('` (45).
- js and browser: wrong replies (236, 242); raises (78, 50).
- every target: `'n' needs a type` (44); `'c' was bound with no type` (44); compiles where
  refused is wanted (28).

On the wire, many shapes pass that fail in-process (a runner's own call differs from a message);
the wire-only failures are the js guard ticket above.

### Probed

No compiler or target code changed: the branch is tests and a script. The report's rows are the
probe: every shape in all nine places, five forms, on js, erlang, rust and browser, built and run,
in-process and on the wire, `ty` matched. `main` beside the branch is the baseline above (the
branch adds rows; the compiler is `main`'s).

| Shapes | main | branch |
|---|---|---|
| compile matrix, 815 on `main`, 890 on the branch, js / erlang / rust / browser | green | green |
| report, 4207 rows a target | — | the baseline above |
| messages: lone positional, two positionals, names only, a List of one, none | — | each passes `_bv_malformed` and the `[T]` check at load; replies as in-process |

Not probed: opre (no opre rows yet).

Test command (test-only branch): `node --experimental-vm-modules --disable-warning=ExperimentalWarning node_modules/.bin/jest --no-coverage --selectProjects js erlang rust browser --testPathPattern=__tests__/types/reply_shape`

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

## Sent back from review (2026-12-12): addressed

1. The `ticket:` field and slug comments are gone; rows are named descriptively, their notes the
   rule each wanted reply rests on.
2. Each harvested ticket names its rows (`## Reply-shape rows`).
3. `UNHARVESTED` is this ticket's harvest log.
4. The report prints row names only.
5. Wire messages, as in Done; the reads cover a lone positional, two positionals, a names-only
   arg, a List of one (`re: 7`, `ty: ["%t", "List", "Integer"]`) and none.
6. The matrix refuses an inner `[T]`; the reader side is `the-reader-takes-an-unreduced-inner-ty`.
7. `a param of an actor`: `ty: ":~Box"`, only `re` (the address) varies.
8. The comment gives the named form as built, `{ k: [5, 'x'] }`.
9. The baseline above.

(The 2026-12-10 send-back's steps were applied before it; the user's decisions above stand.)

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
