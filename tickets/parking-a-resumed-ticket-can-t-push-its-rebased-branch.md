---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/parking-a-resumed-ticket-can-t-push-its-rebased-branch
---
# Fix: `claim.mjs` can't park a rebased branch, and `work` offers a refresh ahead of resume and Queued

Problem: `claim.mjs block` (and `depend`, `release`: `setAside` in kanban/claim.mjs) pushes
`t/<slug>` with a plain `git push -u origin t/<slug>`. A ticket resumed as `/work` says (`git
worktree add … origin/t/<slug>`, then `git rebase main`) has a branch that no longer fast-forwards
origin's, so the push is refused (non-fast-forward) and the park stops half-way: the ticket's front
matter is unchanged, it is still in WIP, and its worktree is kept.

Met 2026-12-26 parking `the-lowered-tree-names-each-call-s-kind`; worked around by replaying the new
commits onto `origin/t/<slug>`.

Expect: the set-aside push uses `--force-with-lease`, as `kanban/branch.mjs` does for review's push,
and a board test parking a ticket whose branch was rebased after it was taken from origin.

## From `claim-work-offers-a-refresh-ahead-of-resume-and-queued` (merged 2026-12-29)

_Fix: `claim.mjs work` offers a refresh ahead of resume and Queued_

Problem: `.claude/commands/work.md`'s work order is land, resume, take from Queued, then refresh
"when there's nothing to resume or take", but `work()` in `kanban/claim.mjs` returns
`refresh <slug>` before it looks at WIP or Queued: with a ticket in Review behind `main`, it hides a
ticket to resume or to take. Met 2026-12-22 under `/queued`: `work` printed
`refresh a-bind-is-one-node-its-type-always-set` while
`codegen-decides-nothing-inventory-and-its-check`, sent back to the top of Queued and waiting on
nothing, was the one to take.

### Expect

- `work()` in the order work.md gives: land; resume; the unblock lines, then queued; refresh only
  when there's none of those. Its comment says the same.
- A test in `kanban/__tests__/claim.test.js`: a ticket in Review behind `main` and one in Queued
  that waits on nothing; `work` offers the Queued one, and the refresh once Queued has none.

## Merged from

- `claim-work-offers-a-refresh-ahead-of-resume-and-queued`

Each holds its own history. Title before the merge: _Fix: parking a resumed ticket can't push its rebased branch_.

## Done

On `t/the-ticket-scripts-do-what-work-md-says`, commit 3d22c55c8.

- `kanban/claim.mjs` `park` (behind `block` and `after`): the push is `--force-with-lease`, as
  `kanban/branch.mjs`'s `pushBranch` is.
- `work()` in work.md's order: land; resume; the unblock lines (this station's Active tickets that wait),
  then Queued's top that waits on nothing; a refresh only when there's none of those. The unblock lines its
  comment named weren't given at all; they are. The comment says the order.
- Tests, `kanban/__tests__/claim.test.js`:
  - "a ticket whose branch was rebased since it was pushed is set aside, its branch on origin replaced":
    parked (`block x paused`), unblocked and claimed again, its commit amended, blocked again. Without the
    fix it fails: `Command failed: git … push -q -u origin t/x`.
  - "a ticket in Queued that waits on nothing before a refresh, the refresh once Queued has none".
  - "no refresh while a ticket is Accepted" keeps its point with Queued empty (it gave `refresh w` with a
    ticket in Queued, which the order puts first).

Board 350 passed.
