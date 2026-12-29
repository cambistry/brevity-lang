---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-call-predicates-over-to-are-shared-by-every-target
---
# The call predicates over `to` should be shared by every target

From the review of `the-erlang-codegen-sends-every-call-by-its-to`; merged with
`a-base-layer-s-call-carries-its-to` (the user, 2026-12-28), which works in the same predicates. notes/codegen-decides-nothing-2026-12-22.md;
notes/every-call-is-a-message-2026-12-24.md.

Today (on `main`, before this branch): each target that emits calls by their `to` spells out what a `to` means in its own copy of the
same predicates, each reading only `to` and `op`:

| Predicate | js (`main`) | erlang (its branch) | rust (its branch) |
|---|---|---|---|
| `isOutside`: an enclosing actor's function or cell | `javascript/expressions.js` | imports `src/call_to.js`'s | `rust/call_to.js` |
| `upTo`: an owner's place in `enclosingChain` | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| `isRemoteNew`: a construction sent to another program | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| the remote construction's address (`to.wire`, or an instance and `to.path`) | `remoteNewTo` | `erlRemoteNewTo` | `remoteNewTo` |

`src/call_to.js` exports `isOutside` (the erlang branch), but js and rust keep their own.

## Work

Expect:

- `isOutside`, `upTo` (the owner's level, throwing for an owner off the chain), `isRemoteNew`,
  and the remote construction's parts (the dependency's wire, or the instance's name and its
  path) from `src/call_to.js`, or as fields the front end writes on the call. Each target keeps
  only how it spells the address.
- The per-target copies removed.
- `erlang/expressions.js`: the comment "How many actors up an enclosing owner is…" moved to
  `upTo` (it sits above `isMemberCall`).

The wire is unchanged: every fixture passes as it is.

Split from `the-js-codegen-sends-every-call-by-its-to` (the user, 2026-12-27). A class block's call
to its base layer should be a message to one layer L, not to self: `base.f()` (src/base_layers.js, marked
`inheritedCall: 'direct'`, `inheritedFrom: L`), an inherited function (`inheritedCall: 'late'`,
src/singleton_classes.js), and a base's cell read or written (`outerBase`, an `OuterSet` with
`outerBase` or `outerSelf`). Today: src/call_to.js writes such a call `{ kind: 'self' }`, which loses L,
and writes no `to` on the base's cell.

## A base layer's call: its `to`

Its `to`, a question of the tree, not the wire (notes/wire-addresses-and-tags-2026-12-27.md is the
wire's). Decided (the user, 2026-12-28, second; notes/a-layer-s-call-addresses-2026-12-28.md, in
place of the first decision's `{ kind: 'static', name, owner: L }` for every inherited name).

Expect:

| Call, in a layer | `to` |
|---|---|
| a name of the layer's own | `{ kind: 'self' }` |
| a name a lower layer answers (`f()`, a cell it doesn't redeclare) | `{ kind: 'self' }`; the layer that answers in the actor's contracted `forwards: [{ op, owner, ty }]` |
| `base::h()`, `base::total`, `base.pub()` | `{ kind: 'static', name, owner: A, base: true }`: delegated, `as` the caller, `self` kept |
| in a parent's code, a name an extender may override | `{ kind: 'self', name, late: true }` (`outerSelf`, `ctxCell`) |
| an enclosing actor's name | `{ kind: 'static', name, owner, up }`, as now |

`isOutside` is `'owner' in to && !to.base`; no target looks an owner up to tell a base from an
encloser. Good for now: the actor-overload overhaul may restate it.

## A base layer's call: then

Expect: the fields read for it gone from each codegen: `outerBase`, `outerSelf`, `inheritedCall`,
`inheritedFrom`, `inheritedOwners`, `inheritedTys`, `forwardFns`, and the js target's `outerLevel`
and `outerClass` where they serve a base's cell (`levelOf`, `setOf`): the places under this ticket
in `__tests__/codegen/decides_nothing_allowlist.json` (`node scripts/codegen_reads.mjs`).

## Done

On `t/the-call-predicates-over-to-are-shared-by-every-target`.

**The predicates.** `isOutside`, `isSelfCall`, `isActorFnCall`, `isRemoteNew` and `isMemberCall` are
src/call_to.js's, imported by each target; the targets' copies are gone (js's `isOwnCall` too). An
enclosing owner's level is written once, `to.up` (`{ kind: 'static', name, owner, up }`, contracted
as `Address.up`), in place of each target's `upTo` over `enclosingChain`. Each target keeps only its
spelling of the remote construction's address (`remoteNewTo`, `erlRemoteNewTo`).

**A base layer's call and cell, by the table above** (src/call_to.js):
- `base::h()` is `{ kind: 'static', name, owner, base: true }` (`isBaseCall`), a delegated call:
  `isSelfCall` holds for it, self kept. `isOutside` is `'owner' in to && !to.base`.
- `base::total`, read or written, the same: src/singleton_classes.js writes it where it resolves
  `base::`, the one place that knows.
- A name a lower layer answers is `{ kind: 'self' }`; a cell's read or write by its bare name is
  `{ kind: 'self', name }`, `late` where an extender may redeclare it (its own or an inherited one,
  in a class block's function). Contracted as `Address.late`.
- The actor's `forwards` (contracted as `Actor.forwards`): each function a lower layer answers
  (`op`, `name`, `owner`, `ty` where it's one) and each cell (`cell`, `owner`, `ty`).
- What the targets read of it is shared: `layerOf(actor, n)` (the layer that answers a call or
  holds a cell: `base::`'s, or by `forwards`), `forwardOps`, `forwardNames`, `forwardOwners`,
  `forwardTys`. Each target's context names the actor generated (`currentActor`; erlang and rust's
  child classes set it).

The targets read none of `outerBase`, `outerSelf`, `outerLevel`, `outerClass`, `inheritedCall`,
`inheritedFrom`, `inheritedOwners`, `inheritedTys`, `forwardFns`: the allowlist lost every place
under `a-base-layer-s-call-carries-its-to` (33), and the contract's uncontracted list those fields.
`base` and `owner` stay uncontracted by name, as other nodes' fields of those names are another
ticket's places: codegen reads a base's owner only through `layerOf` and `forwardOwners`.

The owner tables (`bv_inherited_owner_`, rust's `bv_inherited_owner`, js's `owners`) gain a class
block's arms: inert, since a block reaches its one base whatever owner it's given (`bv_remote_`,
`bv_remote`, js's `baseFor`). Otherwise the generated code is the same as `main`'s on every target
(the layer scripts below, and `delegation.test.js`'s).

Tests: front, `functions/call_to.front.test.js` "a layer's call and cell" (each row of the table,
and `forwards`); runtime, `__tests__/classes/layer_addresses.test.js` on every target (`base::g()`
running the parent's code with self kept, reaching the override; `base::h()`; an inherited call; a
lower layer's one cell written and read; a redeclared cell the parent's code reads; `base::total`).
`super.test.js`, `delegation.test.js`, `extend_remote.test.js` and `layers_remote.test.js` hold the
rest, on every target. The codegen scan's sample reads fields still uncontracted.

### Probed

Each shape compiled and run on js, erlang and rust, `main` (2b2ed6dd0) beside the branch.

| Shape | `main` js / erlang / rust | Branch js / erlang / rust |
|---|---|---|
| `base::g()`, `g` the parent's calling `h()`, `h` overridden | `11` each | `11` each |
| `base::h()`; `@U.a()` (the parent's `@a` calling `h()`); an inherited `g()` | `1`, `10`, `2` each | the same |
| a lower layer's cell written (`total <- total + 1`) and read, here and at the parent | `6`, `6` each | the same |
| a redeclared cell the parent's code reads; `base::total` beside it | `50`, `6` each | the same |
| in a lambda local: `base::g() + g() + total` | `27` / hangs / `27` | `27` / hangs / `27` |
| in a guarded function: `total <- base::total + 1`, `if (c) { return base::h() }`, `return total` | `[1, 7]` each | the same |
| a write to an inherited cell inside an `if` block | refused each | refused each |
| generated code of the layer scripts and `delegation.test.js`'s | — | identical but the owner arms above |

Two gaps, the same on `main`, filed in Exterminate: `fix-a-lambda-called-in-a-class-block-s-function-hangs-on-erlang`
(any lambda local called in a block's function, whatever its body) and
`fix-a-cell-a-class-block-inherits-written-in-an-if-block-is-refused`. Not probed: a class whose
parents are in another file beyond the suite's tests (`extend_remote`, `layers_remote`), remote
services.
