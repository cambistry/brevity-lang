---
created: 2026-12-26
depends_on: the-lowered-tree-names-each-call-s-kind
---
# The JavaScript codegen sends every call by its `to`

Split from `the-lowered-tree-names-each-call-s-kind` (its Scope, 2026-12-26). notes/every-call-is-a-message-2026-12-24.md;
notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 6.

Once `the-lowered-tree-names-each-call-s-kind` lands, every call node carries `to` (`static` | `value` | `self`) and its
wire op, written once in the front end. src/codegen/javascript/ still sorts calls by its own name sets
and by the call-kind fields `tree_contract.js` lists under `the-lowered-tree-names-each-call-s-kind` (`outerFnCall`,
`outerLevel`, `inheritedCall`, `dependencyNames`, `remoteLayers`, `viaInstance`, …).

## Work

- Each call emitted by its `to` and op; how it is delivered (a self send, a walk up the creation
  chain, a wire send) stays the target's, worked out from the tree.
- The name sets for sorting calls removed, and this target's places under `the-lowered-tree-names-each-call-s-kind` in
  `__tests__/codegen/decides_nothing_allowlist.json` gone (`node scripts/codegen_reads.mjs`).
- A runtime test for each kind where the targets disagreed (`the-lowered-tree-names-each-call-s-kind`'s lists: a callee typed
  `Actor` sent `$new`, a union or nullable receiver's class).
