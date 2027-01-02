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
