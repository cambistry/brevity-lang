---
created: 2026-12-27
---
# A base layer's call carries its `to`

Split from `the-js-codegen-sends-every-call-by-its-to` (the user, 2026-12-27). A class block's call
to its base layer is a message to one layer L, not to self: `base.f()` (src/base_layers.js, marked
`inheritedCall: 'direct'`, `inheritedFrom: L`), an inherited function (`inheritedCall: 'late'`,
src/singleton_classes.js), and a base's cell read or written (`outerBase`, an `OuterSet` with
`outerBase` or `outerSelf`). src/call_to.js writes such a call `{ kind: 'self' }`, which loses L,
and writes no `to` on the base's cell.

## Decide

Its `to`, a question of the tree, not the wire (notes/wire-addresses-and-tags-2026-12-27.md is the
wire's). Leaning: `{ kind: 'static', name, owner: L }`, the shape of an enclosing actor's function
(notes/every-call-is-a-message-2026-12-24.md decision 11): outside self, named; delivery (at the
base, or up the creation chain) the target's, from where L stands.

## Then

The fields read for it gone from each codegen: `outerBase`, `outerSelf`, `inheritedCall`,
`inheritedFrom`, `inheritedOwners`, `inheritedTys`, `forwardFns`, and the js target's `outerLevel`
and `outerClass` where they serve a base's cell (`levelOf`, `setOf`): the places under this ticket
in `__tests__/codegen/decides_nothing_allowlist.json` (`node scripts/codegen_reads.mjs`).

## Merged

Into `the-call-predicates-over-to-are-shared-by-every-target` (the user, 2026-12-28), with its
`to` decided there: `{ kind: 'static', name, owner: L }`.
