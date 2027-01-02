---
created: 2026-12-30
branch: t/fix-a-ticket-set-to-won-t-do-keeps-its-branch-after-its-branch-is-deleted
---
# Fix: a ticket set to Won't Do keeps its `branch:` after its branch is deleted

From the review of `github-frontmatter-should-be-kept-in-wip` (2026-12-30), which names a ticket's branch in
its front matter (`branch: t/<slug>`) exactly while origin has it.

Problem: `.claude/commands/work.md`'s Won't Do rule deletes the ticket's worktree, its local `t/<slug>` and
its `t/<slug>` on origin by hand, and leaves its `branch:`. The board's `g` then opens
`…/compare/main...t/<slug>`, a branch that is gone. A ticket merged into another, its branch kept under that
one's `## Branches to draw on`, keeps both until the other lands; then the branch goes, and its `branch:`
stays.

Expect: whatever deletes a ticket's branch on origin takes out its `branch:` in the same push: Won't Do's,
and the branch drawn on, as the other ticket lands. One place does it (a `claim.mjs` command, as `landed`
does for a landing), which work.md names.

Tests: `kanban/__tests__/claim.test.js`: a ticket with `branch:`, its branch deleted, its front matter
without it.

## Done

Commit 6ada1eddb on `t/fix-a-ticket-set-to-won-t-do-keeps-its-branch-after-its-branch-is-deleted`.

- **`node kanban/claim.mjs dropped <slug>…`** (kanban/claim.mjs `dropped`): for each ticket, its worktree, its local `t/<slug>` and its `t/<slug>` on origin deleted, as each is there (`removeBranch`, taken out of `park`, which uses it); then every `branch:` taken out in one push (`dropped: <slugs>`). Uncommitted work in a worktree stops it, as a park's does.
- **work.md:** the Won't Do rule names `dropped <slug>`, and for a branch drawn on (`## Branches to draw on`), `dropped` of each slug drawn on once the other ticket's landing is pushed. `land.mjs` doesn't run it itself: which branches a ticket draws on is in its prose, not its front matter.
- **Tests:** `kanban/__tests__/claim.test.js`: two tickets dropped together (one with work on its branch and `after: z`, one released), each worktree, branch and branch on origin gone, one commit on origin's `kanban`, each `branch:` gone and the rest of the front matter kept; a worktree with uncommitted work keeps its branch.

### Probed

| Case | Result |
|---|---|
| `dropped x y` (the test) | worktrees, local and origin branches gone; one push; `branch:` gone, `after: z` kept |
| `dropped x`, uncommitted work | exit 1, branch kept here and on origin |
| `npm run test:board` | 377 passed |
| the real board's `g` on a dropped ticket | not probed |
