---
created: 2026-12-26
---
# Parking a resumed ticket can't push its rebased branch

`claim.mjs block` (and `depend`, `release`: `setAside` in kanban/claim.mjs) pushes `t/<slug>` with a
plain `git push -u origin t/<slug>`. A ticket resumed as `/work` says (`git worktree add … origin/t/<slug>`,
then `git rebase main`) has a branch that no longer fast-forwards origin's, so the push is refused
(non-fast-forward) and the park stops half-way: the ticket's front matter is unchanged, it is still in
WIP, and its worktree is kept.

Met 2026-12-26 parking `the-lowered-tree-names-each-call-s-kind`; worked around by replaying the new
commits onto `origin/t/<slug>`.

Want: the set-aside push uses `--force-with-lease`, as `kanban/branch.mjs` does for review's push, and a
board test parking a ticket whose branch was rebased after it was taken from origin.
