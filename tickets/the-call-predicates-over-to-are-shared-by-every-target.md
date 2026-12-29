---
created: 2026-12-28
blocked: design
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-call-predicates-over-to-are-shared-by-every-target
---
# The call predicates over `to` are shared by every target

From the review of `the-erlang-codegen-sends-every-call-by-its-to`; merged with
`a-base-layer-s-call-carries-its-to` (the user, 2026-12-28), which works in the same predicates. notes/codegen-decides-nothing-2026-12-22.md;
notes/every-call-is-a-message-2026-12-24.md.

Each target that emits calls by their `to` spells out what a `to` means in its own copy of the
same predicates, each reading only `to` and `op`:

| Predicate | js (`main`) | erlang (its branch) | rust (its branch) |
|---|---|---|---|
| `isOutside`: an enclosing actor's function or cell | `javascript/expressions.js` | imports `src/call_to.js`'s | `rust/call_to.js` |
| `upTo`: an owner's place in `enclosingChain` | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| `isRemoteNew`: a construction sent to another program | `javascript/expressions.js` | `erlang/expressions.js` | `rust/call_to.js` |
| the remote construction's address (`to.wire`, or an instance and `to.path`) | `remoteNewTo` | `erlRemoteNewTo` | `remoteNewTo` |

`src/call_to.js` exports `isOutside` (the erlang branch), but js and rust keep their own.

## Work

- `isOutside`, `upTo` (the owner's level, throwing for an owner off the chain), `isRemoteNew`,
  and the remote construction's parts (the dependency's wire, or the instance's name and its
  path) from `src/call_to.js`, or as fields the front end writes on the call. Each target keeps
  only how it spells the address.
- The per-target copies removed.
- `erlang/expressions.js`: the comment "How many actors up an enclosing owner is…" moved to
  `upTo` (it sits above `isMemberCall`).

The wire is unchanged: every fixture passes as it is.

Split from `the-js-codegen-sends-every-call-by-its-to` (the user, 2026-12-27). A class block's call
to its base layer is a message to one layer L, not to self: `base.f()` (src/base_layers.js, marked
`inheritedCall: 'direct'`, `inheritedFrom: L`), an inherited function (`inheritedCall: 'late'`,
src/singleton_classes.js), and a base's cell read or written (`outerBase`, an `OuterSet` with
`outerBase` or `outerSelf`). src/call_to.js writes such a call `{ kind: 'self' }`, which loses L,
and writes no `to` on the base's cell.

## A base layer's call: its `to`

Its `to`, a question of the tree, not the wire (notes/wire-addresses-and-tags-2026-12-27.md is the
wire's). Decided (the user, 2026-12-28): `{ kind: 'static', name, owner: L }`, the shape of an enclosing actor's function
(notes/every-call-is-a-message-2026-12-24.md decision 11): outside self, named; delivery (at the
base, or up the creation chain) the target's, from where L stands.

## A base layer's call: then

The fields read for it gone from each codegen: `outerBase`, `outerSelf`, `inheritedCall`,
`inheritedFrom`, `inheritedOwners`, `inheritedTys`, `forwardFns`, and the js target's `outerLevel`
and `outerClass` where they serve a base's cell (`levelOf`, `setOf`): the places under this ticket
in `__tests__/codegen/decides_nothing_allowlist.json` (`node scripts/codegen_reads.mjs`).

## Blocked

**Done** (on `t/the-call-predicates-over-to-are-shared-by-every-target`, 106a18934): the first half.
`isOutside`, `isSelfCall`, `isActorFnCall`, `isRemoteNew` and `isMemberCall` are src/call_to.js's,
imported by each target; the targets' copies are gone (js's `isOwnCall` too). An enclosing owner's
level is written once, `to.up` (`{ kind: 'static', name, owner, up }`, src/call_to.js, contracted
as `Address.up`), in place of each target's `upTo` over `enclosingChain`. Each target keeps only
its spelling of the remote construction's address (`remoteNewTo`, `erlRemoteNewTo`). Front, js,
and erlang and rust on classes/services/cam, all green; the allowlist lost ten `owner` reads.

**Waits on** four questions about the base layer's `to`, which the decision
(`{ kind: 'static', name, owner: L }`) leaves open. They are addressing, so no defaults are taken:

1. **How a base's `to` differs from an enclosing actor's.** Both are `static` with an `owner`; a
   target delivers one at the base (`_baseRead`, `bv_base_get_`) and the other up the creation
   chain. Leaning: the enclosing one carries `up` and a base's carries `base: true`, so
   `isOutside` stays `'owner' in to && !to.base`, and no target looks L up.
2. **`super` / `base::h()` (`inheritedCall: 'direct'`) against an inherited call (`'late'`).**
   Both go to L; a direct one skips the block's own overrides in the context's table. Leaning:
   `to.direct: true` on the direct one.
3. **A block's own cell written or read through the context** (`outerSelf`, `ctxCell`: an
   extender may redeclare it, so it's `$set` at the extender). It isn't a base layer's, but the
   ticket lists `outerSelf`. Leaning: `{ kind: 'self', name, late: true }` on the read and the
   `OuterSet`, and the targets read `late` for `_ctxSet` / `bv_ctx_set_`.
4. **A block's forwarding table** (`forwardFns`, `inheritedOwners`, `inheritedTys`): what the
   block answers for its extenders by forwarding to its base, not a call's address. Leaning: one
   contracted table on the actor, `forwards: [{ op, owner, ty }]`, read by each target's block
   info, the three fields gone from codegen.

**Next:** the answers into this ticket; then the base call's and cell's `to` in src/call_to.js
(off `inheritedCall`/`inheritedFrom`, `outerBase`/`outerClass`, `outerSelf`), the targets moved
onto it, the allowlist's places under `a-base-layer-s-call-carries-its-to` removed, and runtime
tests of `super`, `base::h()`, a base's cell and an extender's redeclared cell on every target.
