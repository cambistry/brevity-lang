---
created: 2026-12-22
depends_on: codegen-decides-nothing-inventory-and-its-check, ty-is-the-one-type-field, the-tree-contract-and-its-check
blocked: design
assigned: Chriss-Mac-mini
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

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
