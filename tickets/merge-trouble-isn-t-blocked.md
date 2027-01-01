---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/commit/f80567f21dc0b78a5da00437f207c8352f942638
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

## Sent back from review (2026-12-31)

Reviewed at 3ef206a10. The scripts' half is right; the board's conflict mark never shows on git 2.46.0, and
two board tests fail there.

`@conflicts!` (kanban/bv/model/sync.bv) runs `merge-tree --write-tree --quiet`; `--quiet` isn't an
option of git 2.46.0's merge-tree, which exits 129, so no card is ever `✗`:

    $ git --version
    git version 2.46.0
    $ git merge-tree --write-tree --quiet main t/alpha      (f.txt changed on both sides)
    error: unknown option `quiet'
    exit 129

`npm run test:board` on the branch, this station (git 2.46.0):

    ✕ a branch's state is computed from git: `↑` when origin hasn't all of it, a red `✗` when it conflicts with origin's main
        - "«- Beta ⎇   …   »   ✓ Alpha ⎇✗"
        + "«- Beta ⎇   …   »   ✓ Alpha ⎇"
    ✕ a slug gone beyond kanban, which a rename can't follow: …
        fatal: a branch named 't/alpha' already exists
    Tests: 2 failed, 356 passed, 358 total

The second failure follows from the first: its cleanup (t/alpha deleted, main put back) doesn't run once
an expect fails.

Also: with a commit on main here that origin hasn't (a note committed, not yet pushed), `bringUp` is false
and `land` says "has uncommitted edits the landing touches"; main here has diverged from origin's, which is
what it should say.

    mainBase → fac47db, bringUp → false
    ## main...origin/main [ahead 1, behind 1]

Not settled, the user's to confirm: the ticket asked that the conflicted files go to an agent in the
worktree; the script leaves the rebase in progress for the agent that ran it ("Not done").

Before readying again (a fixup of this child's commit on `t/the-ticket-scripts-do-what-work-md-says`):
1. The trial merge works on git 2.46: no `--quiet` (its output is captured anyway); exit 1 is a conflict,
   any other non-zero a failure the sync says, never read as clean.
2. The branch-state test's cleanup in a `finally`, as `the-board-s-escaped-check-reads-its-configured-remote`'s
   is, so a failure doesn't take the next test down.
3. `land` says main here has diverged from origin's when it has, and names the edits only when they are what
   stopped the fast-forward.
4. Run `npm run test:board` on git 2.46.0 (this station) or say the version it needs in kanban/README.md.

When accepted: file `the-bv-board-s-print-shows-a-branch-s-state` (`--print` shows `↑` and `✗`) at the top of
To Do.

## Done again (2026-12-31)

A fixup of this child's commit on `t/the-ticket-scripts-do-what-work-md-says` (c20372a50).

1. **The trial merge on any git with `--write-tree`.** `@conflicts!` (kanban/bv/model/sync.bv) runs
   `merge-tree --write-tree` without `--quiet`, its output taken and left: 1 is a conflict (`✗`),
   any other non-zero is said on the status line ("sync: a trial merge of t/<slug> failed: …"),
   never read as clean. kanban/README.md says it needs git 2.38 or later.
2. **The branch-state test's cleanup in a `finally`** (kanban/bv/__tests__/sync.test.js), as the
   escaped check's is, so a failure doesn't take the next test down. It holds a step with a stand-in
   `git` on PATH that refuses `merge-tree --write-tree` (exit 129), as a git before 2.38 does.
3. **`land` names why main here wasn't brought up** (`notBroughtUp`, kanban/branch.mjs): off main;
   diverged from origin's ("main here has diverged from origin's, 1 ahead and 1 behind: rebase it
   on origin's"); else the uncommitted edits the fast-forward touches. Tested with a note committed
   on main here and not pushed (kanban/__tests__/land.test.js).
4. **Git 2.46:** not on this station (git 2.50.1 only), so not run there; the stand-in covers the
   failure path, and the trial no longer uses the option 2.46 lacks.

Not settled, still the user's: the conflicted files going to an agent in the worktree; the script
leaves the rebase in progress for the agent that ran it. kulakanban's copy of `kanban/` isn't
updated.

### Probed

| What | Result |
|---|---|
| sync test, the stand-in git refusing `merge-tree` | "sync: a trial merge of t/alpha failed: error: unknown option \`write-tree'" |
| the same test against the old sync.bv | fails at that step; the other 16 pass (its cleanup ran) |
| land with main here 1 ahead of origin's | lands on origin; says main has diverged, 1 ahead and 1 behind; main here left |
| sync (17), land (19) | pass |
