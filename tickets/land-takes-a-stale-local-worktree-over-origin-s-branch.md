---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/land-takes-a-stale-local-worktree-over-origin-s-branch
---
# land.mjs lands a stale local worktree over origin's branch

`investigate-what-a-bind-or-destructure-evaluates-to` landed as 5de6a680 with the content its
branch had when this station readied it, and the commit message of origin's newer tip: the
user's decision (433a710e, the note's `## Decision`) was on `origin/t/<slug>` and was lost.
The note is restored by hand from 433a710e.

Cause: `ensureWorktree` (kanban/branch.mjs) returns an existing `.worktrees/<slug>` as it is;
`land.mjs` never takes origin's branch (`refresh.mjs` calls `takeOrigin`, `land.mjs` doesn't).
A ticket in Review or Accepted is any station's, and the user or another station may push to it.

Want: land takes the branch as origin has it before rebasing, as refresh does; a local branch
ahead of origin (unpushed work) stops the landing rather than being dropped or dropping origin's.
A test: a commit pushed to `t/<slug>` from another clone after this station's worktree was made
lands.
