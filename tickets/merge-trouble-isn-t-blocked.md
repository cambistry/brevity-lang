---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/merge-trouble-isn-t-blocked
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

## Done

On `t/the-ticket-scripts-do-what-work-md-says`, commit 3ef206a10.

**Scripts**
- `kanban/branch.mjs` `mainBase`: origin's `main`, fetched, is what a branch rebases onto; `bringUp`
  fast-forwards the main checkout's `main` to it when it's on `main` and no edit is in the way, else
  leaves it. `review.mjs`, `refresh.mjs` and `land.mjs` use it in place of `catchUp`, which required it.
- `land.mjs` pushes the squashed commit as origin's `main` (`t/<slug>:main`), and says when the main
  checkout's `main` stays behind. With no origin, it fast-forwards `main` here as before.
- `rebase` leaves a conflicting rebase in progress in the worktree and gives the files in conflict;
  each script's message names them and says to resolve, `git rebase --continue`, and run it again. Run
  again unresolved, it names them again. It was aborted.
- `.claude/commands/work.md` and `kanban/README.md` say so.

**Board** (`kanban/bv`): Sync computes `conflicted` (a trial merge, `git merge-tree --write-tree`, of
the branch with origin's `main`) and `unpushed` (a branch here with commits origin's hasn't, or none on
origin). A card shows `↑` and a red `✗` after its `⎇`. "Behind main" was already shown: no `✓` in
Review or Accepted.

### Probed

| Case | Result |
|---|---|
| ready, the main checkout with an edit to a file main changed | rebased onto origin's main, pushed; main here unmoved, the edit kept |
| ready, the main checkout off main | rebased and pushed |
| land, the main checkout with an edit the landing touches | landed on origin; main here unmoved, the edit kept, said |
| land, off main | landed |
| ready, land and refresh with a conflict | left mid-rebase, `src.txt` named; resolved and continued, each goes on |
| board: a branch conflicting with main, then a commit here | `⎇✗`, then `⎇↑✗`; gone with its branch |

Board 354 passed.

### Not done

- The ticket's "the conflicted files to an agent": the script hands them to the agent that runs it
  (left mid-rebase, named), as work.md's procedure has it. A script starting an agent of its own is a
  choice no note makes.
- `blocked` keeps `design` and `paused` (`BLOCK_REASONS`), both the user's; a ticket set aside leaves
  WIP, so none in WIP is stale-flagged. "Waiting on you" is the red `design` tag, as before.
- `--print` (`view/print.bv`) doesn't show `↑`/`✗`.
- kulakanban's copy of `kanban/` isn't updated.
