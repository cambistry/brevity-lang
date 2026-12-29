---
created: 2026-12-22
---
# Readying and parking should remove the ticket's worktree

The rule (the user, 2026-12-22): a worktree is kept locally only while its ticket is in WIP. It is
in `.claude/commands/work.md` ("A worktree is kept here only while its ticket is in WIP").

Today: it's done by hand after the scripts.

## Expect

- `kanban/review.mjs`, once it has pushed `t/<slug>` and moved the ticket to Review, removes
  `.worktrees/<slug>` and the local `t/<slug>`, after checking origin holds the branch's head.
- `kanban/claim.mjs block` / `depend`, setting aside a ticket with work on it, the same once the
  push is confirmed (with none it removes them already).
- A tree with anything uncommitted or untracked isn't removed: the script says so and stops.
- `refresh.mjs` stays as it is today (a tree it makes is removed after; a red run keeps it to settle).
- The manual step dropped from `work.md`; tests in `kanban/__tests__/` (review and claim); the
  change copied to `~/code/kulakanban`.
