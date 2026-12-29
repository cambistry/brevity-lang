---
description: Work a parent ticket's children on the parent's one branch, landed together
argument-hint: "<parent slug or title>"
---

Work the parent ticket `$ARGUMENTS` (a slug, or words of its title: find it with
`npm run board -- --print`, the one ticket with a `children:` line that matches; none or several,
name what matched and stop). This is the user's word to start, and a self-supervised run as `/work`
is: read `.claude/commands/work.md` first. Its procedure holds throughout, but for what follows.

## One branch

- The parent's branch, `t/<parent>`, in `.worktrees/<parent>`, holds every child's work: one commit
  a child, in the order the parent lists them (its `## Order`, else `children:`). A child has no
  branch and no worktree of its own.
- Only the parent links the branch, in its `commit:`. A child's front matter gets no `commit:`.
- The worktree comes as work.md's Starting a ticket makes it, with the parent's slug: from
  `origin/t/<parent>` when it's there (then `git rebase main`), else from `main`.

## Each child, in order

1. Skip those in Review, Accepted or Done. The next is the first child in neither.
2. A child paused or blocked by a process choice (`blocked: paused`, its `## Blocked` naming this
   branch) is resumed: `claim.mjs unblock <child>`, its Blocked section read for where it stopped.
   One `blocked: design` waits for the user: as work.md's Parking, and the run stops there, since
   the later children stack on it.
3. `node kanban/claim.mjs claim <child>`: the child goes into WIP, and the parent follows it.
4. Work it in `.worktrees/<parent>`, as work.md says: design questions first, then the work, its
   tests and the self-review with its `### Probed` table in the child's Done section. A `WIP:`
   commit left by a pause is amended into the child's one commit; `claim.mjs touch <child>` after
   each commit.
5. **Ready it,** from the main checkout, in two steps, never `review.mjs <parent>` whole (it would
   move the parent to Review):
   ```
   node -e "import('./kanban/review.mjs').then(m => m.ready('<parent>', { test: '<command>' }))"
   node kanban/claim.mjs review <child>
   ```
   The first rebases `t/<parent>` on `main`, tests the whole branch (the test choice is work.md's:
   the full suite for compiler work) and pushes it; red or a conflict, nothing is pushed, and it's
   fixed in the worktree and run again. The second moves the child to Review and drops its claim,
   and writes a `commit:` linking `t/<child>`, which doesn't exist: take that line out of the
   child's front matter in `.kanban`, and commit and push it (`ticket: <child>`).
6. On to the next child, on the same branch, with the earlier ones beneath it.

Parking a child: as work.md's Parking, its work committed on `t/<parent>` as `WIP: <child>` and
pushed there; its `## Blocked` names the parent's branch.

## Review and landing

- A child is reviewed as its own commit on the parent's branch (`git show` of it), the commits
  below it being its siblings'. A send-back is fixed in that child's commit (an `--autosquash`
  fixup), the branch readied again.
- They land together, once the user has accepted every child: the parent to Accepted (a board
  move), then `node kanban/land.mjs <parent> --message <file> --test "<command>"`, one squash of
  the whole branch, its message a paragraph a child. Then each child to Done with the landing
  commit: `node kanban/claim.mjs landed <child> --commit <hash>`.
- A child the user rejects holds the landing back: it's fixed on the branch, as a send-back is.

## The end

When every child is in Review or later, or the run stops on a question: report once, a line a
child (readied, parked, its question), and the branch's state against `main`.
