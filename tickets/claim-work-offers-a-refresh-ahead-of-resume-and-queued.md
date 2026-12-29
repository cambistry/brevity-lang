---
created: 2026-12-22
---
# Fix: `claim.mjs work` offers a refresh ahead of resume and Queued

Problem: `.claude/commands/work.md`'s work order is land, resume, take from Queued, then refresh
"when there's nothing to resume or take", but `work()` in `kanban/claim.mjs` returns
`refresh <slug>` before it looks at WIP or Queued: with a ticket in Review behind `main`, it hides a
ticket to resume or to take. Met 2026-12-22 under `/queued`: `work` printed
`refresh a-bind-is-one-node-its-type-always-set` while
`codegen-decides-nothing-inventory-and-its-check`, sent back to the top of Queued and waiting on
nothing, was the one to take.

## Expect

- `work()` in the order work.md gives: land; resume; the unblock lines, then queued; refresh only
  when there's none of those. Its comment says the same.
- A test in `kanban/__tests__/claim.test.js`: a ticket in Review behind `main` and one in Queued
  that waits on nothing; `work` offers the Queued one, and the refresh once Queued has none.
