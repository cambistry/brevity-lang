---
created: 2026-12-08
---
# Fix: merge trouble is flagged "blocked"; the board should show it, the scripts resolve it

Problem: three finished tickets sat flagged blocked a morning because `main` couldn't catch up past
an uncommitted note edit in the main checkout: hidden as needing the user, when nothing did.

Expect: "blocked" means waiting on the user's decision or on another ticket's design, nothing else
(the user, 2026-12-08). So:

**Board** (`kanban/bv`)
- A ticket's branch state is computed from git, never a flag: behind `main`, conflicts with
  `main` (a trial merge), pushed or not. Shown on its card; nothing to set or clear.
- "Waiting on you" only for a ticket with an open question (a `## Blocked` section naming one,
  or its successor), the question shown.
- The `blocked` flag goes, or keeps only that meaning; a stale flag (a ticket out of WIP still
  flagged) can't happen.

**Scripts** (`kanban/review.mjs`, `kanban/refresh.mjs`, `kanban/land.mjs`, `kanban/branch.mjs`)
- A dirty main checkout doesn't stop them: a ticket's branch rebases onto `origin/main` in its
  worktree; the main checkout's `main` is brought up only when it can be, never required.
- A rebase conflict goes to resolution, not a stop: the conflicted files to an agent in the
  worktree (keep both sides' intent; where they collide, the newest landed decision), then the
  tests, then on. A stop only when two of the user's decisions contradict: that ticket waits on
  the one question, said in chat.
- A red run after a rebase: the same, fixed in the worktree and run again before a stop.

Expect, tests: the board's, for the computed states; the scripts', for a rebase onto `origin/main`
past a dirty main checkout, and a conflict handed to resolution.
