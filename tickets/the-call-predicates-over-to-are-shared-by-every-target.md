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

## Progress

**Done** (on `t/the-call-predicates-over-to-are-shared-by-every-target`, 106a18934): the first half.
`isOutside`, `isSelfCall`, `isActorFnCall`, `isRemoteNew` and `isMemberCall` are src/call_to.js's,
imported by each target; the targets' copies are gone (js's `isOwnCall` too). An enclosing owner's
level is written once, `to.up` (`{ kind: 'static', name, owner, up }`, src/call_to.js, contracted
as `Address.up`), in place of each target's `upTo` over `enclosingChain`. Each target keeps only
its spelling of the remote construction's address (`remoteNewTo`, `erlRemoteNewTo`). Front, js,
and erlang and rust on classes/services/cam, all green; the allowlist lost ten `owner` reads.

**Next:** each base call's and cell's `to` as the table above, in src/call_to.js (off
`inheritedCall`/`inheritedFrom`, `outerBase`/`outerClass`, `outerSelf`/`ctxCell`), and the actor's
`forwards` (off `forwardFns`, `inheritedOwners`, `inheritedTys`), both contracted; the targets moved
onto them, the allowlist's places under `a-base-layer-s-call-carries-its-to` removed, and runtime
tests of `base::h()` (its parent's code reaching the extender's override), an inherited call, a
base's cell and an extender's redeclared cell on every target.
