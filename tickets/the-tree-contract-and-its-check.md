---
created: 2026-12-22
depends_on: the-front-test-project, codegen-decides-nothing-inventory-and-its-check
assigned: Chriss-Mac-mini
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
