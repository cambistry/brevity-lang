---
created: 2026-12-22
---
# The tree fields codegen reads should each be decided

Follow-up of `the-tree-contract-and-its-check` (notes/tree-contract-2026-12-22.md decision 3).

Today: the fields front-end passes set that codegen reads, and that no Queued restructure replaces,
are listed uncontracted under this ticket in `src/tree_contract.js` (`DECIDE`): `address`,
`selector`, `blockParent`, `launched`, `grantOf`, `ctxCell`, `subscribed`, `liveArg`,
`deferredConstruct`, `pendingCells`, the class block's `singletonOf`, `membersOf`, `membersClass`,
`enclosing` (the parser sets them on nodes it built), … 72 fields, 647 codegen reads on the
allowlist.

## Expect

Each is decided, by reading what codegen does with it:

- **A rule codegen decides** from it: to a restructure ticket (an existing one, or filed), designed
  there, never contracted as it stands.
- **Structure** the tree should carry plainly: into the contract with a reason, a `front` test and
  a printer form, by its own ticket.
- **A name collision**, codegen reading the same name off a non-tree object (`ast` from
  `extract`, single-letter records, `address` of a plover op): the check taught to tell them
  apart, or the name kept off the tree.
- **Dead**: dropped from the pass and codegen.

No field contracted without a reason (the user, 2026-12-22).

## The scan's gaps (notes/tree-contract-2026-12-22.md, Open)

Today:

- A field set by a computed key (`n[k] = …`, `{ [k]: v }`) isn't found.
- Structure is told by name: a field the parser builds a node with that a pass also sets (`cell` on
  a pass's `CellNotify`, `defaultValue` set by type_defaults.js, `supertype` renamed by
  singleton_classes.js, `optional`) passes as structure.

Expect: each is decided as the rest, or the scan taught to tell a pass's write from structure.

## Added (2026-12-27)

To decide too, from `the-js-codegen-sends-every-call-by-its-to`'s split: a class's composition,
which no call's `to` replaces: `remoteLayers`, `remoteBase`, `remoteClassNames`, `viaBlock`,
`passesRequestFrom`, `dependencyTypes`, `isClass`, `home`, `localObject`, `wireTarget`, and the
inherited members (`inheritedParams`, `inheritedFunctions`, `inheritedState`, `inheritedInit`), on
every target.
