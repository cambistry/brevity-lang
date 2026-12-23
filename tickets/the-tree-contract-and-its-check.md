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

## Blocked

**Question:** which fields does the contract start with?

A bind's type and `declared` are settled. But front-end passes set many more fields that codegen
reads today, besides the parser's structure (`name`, `value`, `args`, `body`): `plover` (22
reads), `wireTag` (12), `outer` (26), `outerFnCall` (22), `outerLevel` (15), `inheritedCall` (12),
`singletonOf` (56), `membersOf` (53), `blockParent` (36), `remoteLayers` (25), `launched` (20),
`waits` (18), `overloadMode` (9), `ploverAddress` (7), … about 50, on nodes and on actors.

- **A. The bind's fields alone.** `Assign`: its type (its binding's `ty`) and `declared`. Every
  other field enters with the ticket that settles its rule (`the-lowered-tree-names-each-call-s-kind`
  replaces `plover`/`membersOf`-style call routing, `a-closure-construction-is-one-node` the
  `outer*` reads, …). The join's field list still names all ~50, so a codegen read of one is
  allowed only by a row of the allowlist under its ticket: the inventory grows by those reads.
- **B. Everything set today.** Each of the ~50 fields gets a contract entry, a printer form and a
  `front` test now, and the restructure tickets change entries as they replace fields.

Leaning **A**: B tests now what Queued replaces, and A still holds every read to a ticket.

Settled from the notes, not asked:
- A bind's type in the contract is its binding's `ty` (codegen-decides-nothing decision 2); the
  bind node has no `ty`, and codegen's reads of `typeNameEnc` stay on the allowlist under
  `ty-is-the-one-type-field`. The printer reads the binding's `ty`.
- The join is by field name: a codegen read can't show its node's kind. A read of a decision field
  (the type fields and the fields above) passes when the contract holds the field, or the
  allowlist does with a ticket.
- Each contract field names its `front` test; the check finds the test and that the printer shows
  the field (a change to it changes the printed line).

**Done:** nothing on a branch. **Next:** the contract as data (src/), the printer reading it, the
check in `__tests__/front/`, the inventory's scan extended to the field list.
