---
created: 2026-12-22
depends_on: codegen-decides-nothing-inventory-and-its-check, ty-is-the-one-type-field, the-tree-contract-and-its-check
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
