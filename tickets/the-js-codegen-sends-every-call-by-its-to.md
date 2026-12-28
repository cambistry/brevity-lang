---
created: 2026-12-26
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

## Decisions (2026-12-27, the user)

- **Calls by `to`, the wire unchanged.** The address's wire spelling is a design of its own
  (notes/wire-addresses-and-tags-2026-12-27.md); this ticket sends the messages it sends today.
- **An enclosing actor's cell is `to` too:** src/call_to.js writes `{ kind: 'static', name, owner }`
  on its read (`Identifier`, `RefRead`) and its write (`OuterSet`), as decision 11 names a cell
  with a function.
- **The split:** a base layer's call and cell to `a-base-layer-s-call-carries-its-to`; a
  subscription, a set on another actor and a value's address to `every-message-carries-its-to`; a
  class's composition to `the-tree-fields-codegen-reads-are-each-decided`. The erlang and rust
  tickets are narrowed alike.
