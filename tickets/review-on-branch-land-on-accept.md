---
created: 2026-12-05
---
# Review on the branch, land on Accepted

The user (2026-12-05): work in Review stays on its branch. Before a ticket moves to Review, its
branch is rebased onto main and the full suite runs to green, and the branch is pushed, so it can
be reviewed. Accepted (after Review) is the user's call. In addition to looking for work in Queued,
I look for work in Accepted: a final rebase and full suite run, then a squash merge onto main;
obvious merge conflicts I resolve, and a ticket that needs input I annotate as blocked. Idle work:
rebasing the tickets in Review onto main and rerunning the suite.

Scripts, each its own step:
- `kanban/review.mjs <slug>`: main up to origin's, the branch rebased onto it, the full suite
  green, the branch pushed, the ticket moved to Review (its claim released). The worktree stays.
- `kanban/refresh.mjs`: each ticket in Review with a worktree here, rebased onto main when main
  has moved, the suite rerun unless what main gained touches nothing a test reads, the branch
  pushed again; a conflict is said and left for me.
- `kanban/land.mjs <slug>`: an Accepted ticket, landed as today (lease, rebase, suite, squash, push
  main); then its remote branch and worktree go, and its commit link is written. It stays in
  Accepted (Done is the user's call). Its worktree is made from `origin/t/<slug>` when this station
  has none.

Memory follows: the landing flow, idle work, and pushing `t/*` branches.
