---
created: 2026-12-22
depends_on: ty-is-the-one-type-field, a-bind-is-one-node-its-type-always-set, the-tree-contract-and-its-check
assigned: Chriss-Mac-mini
---
# A typed bind of a held actor is lowered once

notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 3. Found by
`codegen-decides-nothing-inventory-and-its-check`.

`n T = c`, where `c` may hold an actor (a child, an instance made here, a remote) or a value:
the actor is asked for `T` (`$as`), the value checked (`bv_as`). Which, and the check's
descriptor, is chosen in each codegen by its own name sets: js `actorAskedAs`,
`genTypedAssignStmt`; erl `genLocals` (its `holdsAddress` branch); rs
`handleTypedAssign_ChildActorRef`, `_RemoteInstanceVar`, `_LocalInstanceVar` (which calls
`asDescriptor` from src/as_check.js itself), `genRustTypedAssignBody`. An untyped bind from an
address gets neither.

## Work

- `as_check` lowers the bind's value once: an `AsExpr` saying ask or check, with its descriptor,
  read from the value's `ty`.
- Each codegen emits it; the three sortings and rs's `asDescriptor` call go (the check's
  allowlist row for it removed).
- A runtime test on every target for each holder (child, instance here, remote, a value).

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.
