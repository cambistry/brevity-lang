---
created: 2026-12-22
assigned: Chriss-Mac-mini
blocked: design
---
# The tree's contract, and its check

notes/front-end-tests-2026-12-22.md decisions 3 and 6; notes/codegen-decides-nothing-2026-12-22.md
decision 6.

## Want

- The contract as data: for each node kind, the fields codegen may read. It starts with what the
  front end decides today, and each restructure ticket adds its fields.
- A check that every node kind and contract field has a `front` test; one added without fails.
- Its relation to the inventory (`scripts/codegen_reads.mjs`, its allowlist): the allowlist is what
  codegen still decides, the contract what it may read. One check of both where they meet (a codegen
  read of a field outside the contract and off the allowlist fails), so a lowered rule leaves the
  allowlist and enters the contract in one change.

## Decisions

- **The contract starts with the bind alone** (the user, 2026-12-22, option A): `Assign`, its
  type (its binding's `ty`) and `declared`. Option B (an entry for every field set today) was
  passed over: it would make improvised fields the rule.
- **No field enters the contract without a reason** (the user, 2026-12-22). The ~50 fields
  front-end passes set that codegen reads (`plover`, `wireTag`, `outer*`, `singletonOf`,
  `membersOf`, `blockParent`, `remoteLayers`, `launched`, `waits`, `overloadMode`,
  `ploverAddress`, …) are sorted here:
  - one a Queued ticket replaces is allowlisted under it, never contracted; its replacement is
    designed there;
  - every other is allowlisted under one investigation ticket, filed here, which decides each:
    a rule codegen shouldn't decide (to a restructure, designed properly), structure, or one to
    drop. None is contracted as it stands.
  The check lists them all: a codegen read of one passes only by an allowlist row naming its
  ticket.
- A bind's type in the contract is its binding's `ty` (codegen-decides-nothing decision 2); the
  bind node has no `ty`, and codegen's reads of `typeNameEnc` stay on the allowlist under
  `ty-is-the-one-type-field`. The printer reads the binding's `ty`.
- The join is by field name: a codegen read can't show its node's kind.
- Each contract field names its `front` test; the check finds the test, and that the printer
  shows the field.
