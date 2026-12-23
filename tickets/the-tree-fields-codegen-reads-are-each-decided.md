---
created: 2026-12-22
---
# The tree fields codegen reads are each decided

Follow-up of `the-tree-contract-and-its-check` (notes/tree-contract-2026-12-22.md decision 3). The
fields front-end passes set that codegen reads, and that no Queued restructure replaces, are
listed uncontracted under this ticket in `src/tree_contract.js` (`DECIDE`): `address`,
`selector`, `blockParent`, `launched`, `grantOf`, `ctxCell`, `subscribed`, `liveArg`,
`deferredConstruct`, `pendingCells`, … about 60, 464 codegen reads on the allowlist.

## Want

Each decided, by reading what codegen does with it:

- **A rule codegen decides** from it: to a restructure ticket (an existing one, or filed), designed
  there, never contracted as it stands.
- **Structure** the tree should carry plainly: into the contract with a reason, a `front` test and
  a printer form, by its own ticket.
- **A name collision**, codegen reading the same name off a non-tree object (`ast` from
  `extract`, single-letter records, `address` of a plover op): the check taught to tell them
  apart, or the name kept off the tree.
- **Dead**: dropped from the pass and codegen.

No field contracted without a reason (the user, 2026-12-22).
