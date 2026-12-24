---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-closure-construction-is-one-node
---
# A closure construction is one node

notes/codegen-decides-nothing-2026-12-22.md decisions 1 and 5, for captures. Depends on `codegen-decides-nothing-inventory-and-its-check`
(the node's shape, the user's to decide).

Where a closure's captures live, and when a construction is a new one, is laid out per target:
js `#_caps`/`snapshotCaptures`, erlang `bv_caps_`/`erlRestoreCaptures`, rust `__caps`. The
closures branch added a mechanism to each and missed a js entry point (`classFn`);
`closures-from-one-site-share-their-captures` is parked on this (Exterminate, `blocked: design`).

## Work

- The lowered tree has one construction node: its site's path, its captures by name and `ty`,
  and whether each construction is its own. Every place a closure is made lowers to it.
- One runtime primitive per target makes and reads a construction; codegen emits the node.
- `closures-from-one-site-share-their-captures` and
  `an-overload-s-clauses-from-one-site-share-their-captures` pass on it.

## Decisions

2026-12-22, with the user, on the node proposed in notes/codegen-decides-nothing-2026-12-22.md
"Open" (`{ type: 'Closure', site, fn, captures: [{ name, binding, ty, by }], ty }`):

1. **Each construction is addressed under its site:** its site's address with an id last,
   counted per site by the actor that made it (`#<:make!:g:1>`), its captures kept there; one
   that captures nothing keeps its site's address. As decided 2026-12-19 for
   `closures-from-one-site-share-their-captures` (its note, closures-per-construction-2026-12-20.md,
   is on that branch). The node carries the site; the id is the run-time part.
2. **Own cells read `captures`:** the cells a function leaves out of its per-call save and
   restore (`ownCellNames`) are the `by: 'cell'` captures of the `Closure` nodes in its body.
   Its walk of nested function literals goes.
3. **Replays keep a list of their own,** lowered once onto the function node by the front end:
   what it reads from outside itself, following its calls (`capturedRefs`; notes/subscribability-2026-11-23.md
   rule 1), a closure's `by: 'cell'` captures among them. No codegen rebuilds it.
   `@total = { return base() + 1 }`, `base` reading a cell, captures nothing and still replays.
4. **A captured cell is read live** (`by: 'cell'`), on every target: a lambda sees the cell as it
   is when it runs. Erlang's bound case (`erlCaptureSource`, the value as it held) changes.

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

### Defaults taken (2026-12-24)

- **The node is fields on `Function`,** not a `Closure` wrapper: `at` (its site), `captures`
  (`[{ type: 'Capture', name, ty, by }]`, each with its `binding`), `readsItself`, and
  `perConstruction`, set by `lowerCaptures` (src/captures.js) after names are bound. A wrapper
  would move every place that reads a `Function` value for no field it doesn't already carry.
- **`perConstruction` only where a value is kept:** a closure with a string `at` and a
  `by: 'value'` capture. One capturing only cells (read live, decision 4) or nothing keeps its
  site's address.
- **The overload's case is left to its ticket.** An overload written in a body and read as a
  value isn't a `Function` in the lowered tree: src/parser.js `settleClauseCalls` lifts it to a
  private function (`~__clauses0`) and what it reads to actor cells, set where it's bound. Making
  each value a construction means deciding what an overload value's construction is (addressing),
  so `an-overload-s-clauses-from-one-site-share-their-captures` keeps it, now to build on this
  ticket's node rather than on `closures-from-one-site-share-their-captures`. Its case replies
  `21`, `21` here, as on `main`.

## Done

1. **Each construction is addressed under its site** (decision 1), driven by `fn.perConstruction`,
   one primitive per target: js `#_capNew`/`#_caps` and `_bv_arm`/`_bv_cap_key` (runtime/wire.js),
   the construction carried through `_callRooted`'s relays (`_capOf`, up and down) and kept out
   of `#_fnOut`; erlang `erlConstruction` (`bv_cap_new_`), `bv_cap_site_`, `bv_cap_arm_`,
   `bv_cap_note_`, `bv_cap_`, `bv_cap_self_`; rust `bv_cap_new`, `bv_cap_site`, `bv_cap_note`,
   `bv_cap`, `bv_made_arm`. Which sites, which captures and the self value come from the node;
   no codegen walks a body for them. The parked branch's js gap (an instance's closure handed to
   another actor and called by its root path read the last construction's) is fixed and tested.
2. **Own cells read `captures`** (decision 2): `ownCellNames` excludes the `by: 'cell'` captures
   of nested `Function`s and `SubscribeCall`s; its walk of function literals is gone.
3. **Replays keep a list of their own** (decision 3): `cellReads` on every `FunctionDecl` of an
   actor and every `SubscribeCall`, following calls; `replaysOn(fn)` reads it on js, erlang and
   rust, and throws where it's missing. It finds what the name walk missed (reply shorthand), and
   loses nothing it found (compared function by function over the corpus).
4. **A captured cell is read live** on every target (decision 4); erlang's bound case reads the
   cell (`erlLambdaCaptures`), which also fixed a negated captured cell erroring on `main`.
5. Free-variable walks deleted: js `collectFreeVars` reads `captures`, erlang `erlCollectFreeVars`
   and rust `findFreeVarsSimple` are gone.

Tests: `front` `functions/captures.test.js` and `functions/cell_reads.test.js`, the contract's
changes for each field (`Function.captures`/`readsItself`/`perConstruction`, `Capture.by`,
`SubscribeCall.captures`/`cellReads`, `FunctionDecl.cellReads`); runtime
`functions/closures_per_construction.test.js` (from the parked branch, plus the instance-handed
step), a captured cell's describe in `functions/closure_captures.test.js`, the named and bare
sub replays in `functions/subscribe.test.js`, `lambda_value.test.js`'s constructions' addresses.

Filed: `extract-s-snapshot-pass-reads-cells-by-name` (To Do), the last name-based reader
(`capturedRefs`, before names are bound); `rust-an-inlined-local-function-s-fallback-reply-is-bound-as-a-value`
(Exterminate), met writing a test, on `main` too.

### Probed (2026-12-24)

`main` f74163ecc and the branch, js / erlang / rust, run.

| shape | main | branch |
|---|---|---|
| a named closure kept by one instance then another (`make!(1,0)`, `make!(2,1)`, `callA`) | 2, all | 1, all |
| an inline lambda given to an instance bound by an `if`, one then the other | 106, all | 105, all |
| an inline lambda in a private function, each instance in turn | 40, all | 30, all |
| an instance's closure handed to another actor, called by its root path | js 7 (the parked branch's gap) | 6 / 7, all |
| two constructions replied out and called back at their addresses | last made | each its own, all |
| a construction's call to itself (`:recur:g:1` after `recur(8)`) | n/a (no ids) | 7, all |
| a never-made id, an id after a site capturing nothing | unhandled (no ids) | unhandled, all |
| a capturing site's bare path | the last made | unhandled, all |
| a closure capturing nothing replied (`#<:plain:g>`) | as is | the same, all |
| a closure capturing only a cell replied (`#<:cellOnly:g>`), kept by two, cell then set | 12, 12 | the same, all |
| inline lambdas in two branches given to two instances | 3, 5 | the same, all |
| an overload in a body read as a value, kept by two (the overload ticket's) | 21, 21 | 21, 21 (left to its ticket) |
| a captured cell negated, in a call, held and called later | erlang errors on the negation | -8, 9, 5, all |
| a sub replaying when a cell a named or bare local function reads is set | no replay | replays, all |
| the corpus (6,734 sources, 20,328 outputs) | | no new errors; outputs change by the construction runtime each actor carries |

Not probed: a `$sub` to a capturing closure that reads a cell (filed before:
`a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes`).

## Accepted (review, 2026-12-24)

The two departures confirmed: fields on `Function` (not a `Closure` wrapper), the overload's case
left to its ticket. Follow-up: `js-a-closure-returned-by-a-local-function-isn-t-answered-when-called-back`
(top of To Do). Lands before `rename-plover-to-wire`; conflicts with `every-bind-takes-one-path`,
`the-front-end-types-once`, `one-answer-to-what-a-call-replies`,
`a-typed-bind-of-a-held-actor-is-lowered-once` (mostly front helpers and contract lists: both
sides' entries kept) and `rename-plover-to-wire`.
