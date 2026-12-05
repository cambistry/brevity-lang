---
name: ticket_worktrees
description: Every ticket gets a branch in its own worktree; a blocked ticket is parked there and the queue moves on
metadata:
  type: feedback
---

Every ticket I start is worked on its own branch, in a worktree under `.worktrees/`. The main checkout stays on `main` for the user's design and workflow sessions: I never switch it off `main` or edit it for ticket work. Non-ticket work (notes, memory, a quick fix asked in chat) stays on `main` as before.

**Why:** tickets sometimes need the user while they're away or asleep. A parked branch lets the queue move on without a question blocking the session, and a separate worktree keeps ticket work out of the tree the user's other sessions use.

## Starting a ticket
- Claim it first ([workflow](workflow.md)): `node kanban/claim.mjs next` or `claim <slug>`, unless the user moved it to WIP on this station's board, which claimed it already.
- From the main checkout: `git worktree add .worktrees/<slug> -b t/<slug> main`.
- Link the shared caches into it: `ln -s ../../node_modules .worktrees/<slug>/node_modules` and `ln -s ../../../rust/cache .worktrees/<slug>/rust/cache`. The cache is keyed by a hash of the generated Rust, so sharing it is safe.
- Clone the cargo workspaces, don't link them: `cp -cR rust/w* .worktrees/<slug>/rust/` (APFS copy-on-write: instant, no disk until written). They hold the compiled dependencies, so the worktree skips a dependency build per worker. A clone shares no mutable state, so even an accidental parallel run can't poison another tree.
- Entries built in a worktree record its test paths, so removing the worktree makes the sweep drop them, and `main` rebuilds those tests after landing. Expected; not a fault. If Rust results are inexplicable, suspect the shared cache and ask.
- Copy the main checkout's `rust/src/main.rs` into the worktree's `rust/src/` (it's gitignored). Without it, cargo in `rust/w*` fails to parse the parent `rust/Cargo.toml` ("no targets specified").
- Work, test and commit inside `.worktrees/<slug>`. Name it in every command (`cd .worktrees/<slug> && …`) rather than trusting a carried `cd`.
- Board moves and ticket text happen in `.kanban` ([workflow](workflow.md)): from a worktree, the ticket is `../../.kanban/tickets/<slug>.md`.

## Blocked
A ticket is blocked when I move on to another ticket while it waits: on a design question for the user that a sensible default can't settle, or on other tickets that must land first.
1. Add a `## Blocked` section to the ticket in `.kanban`, committed and pushed on `kanban` ([workflow](workflow.md)): what it waits on (the question, the options and my leaning; or the tickets, by slug), what's done, what's next. It must be enough to resume from cold, since my memory of the ticket won't survive compaction.
2. Commit on `t/<slug>` with the message `WIP: <slug>`. Standing-authorized, branch only. Never stash: stashes are shared across worktrees and invisible on the board.
3. For a question, ask in chat, naming the slug, and send a push notification.
4. Move its board line to the bottom of Blocked ([workflow](workflow.md)), and start the next Queued ticket in a new worktree.

Never wait at a prompt while working the queue. Ask and move on.

## Rejected
A ticket the user rejects from Review goes to reJected (the `rejected` list), and its open `## Rejected` section (no `Answered by` line) says why; `--print` marks it `!rejected`. Read that before the fix. Its work landed, so it keeps its `kanban/landed` line, and the fix's landing commit doesn't add it again. Its fix is the ticket reopened, landed under its own slug, or a follow-up ticket landed with `--answers <rejected-slug>`; either way `land.mjs` answers the section and moves the rejected ticket back to Review. Take it up as an unblocked ticket: after the active one, before any new Queued ticket.

## Unblocked
- When the user answers, write the answer into the ticket in `.kanban`, in place of `## Blocked`, as a decision. When the tickets it waited on have landed, drop the section and `git rebase main`.
- Finish the active ticket first (one ticket at a time). Then resume the unblocked one, before any new Queued ticket: move its line from Blocked to the bottom of WIP (`lists/active`).

## Landing
1. If the ticket's file has uncommitted edits in `.kanban` (a Blocked section, a decision), commit and push them on `kanban` first.
2. Check the work is on the branch: everything committed in the worktree (a `WIP:` commit is fine), and `git status --short` in the main checkout shows none of it. A shell `cd` that carried back to the main checkout once left a ticket's edits there, and the landed commit held only the ticket's bookkeeping.
3. Write the commit message to a scratchpad file, then from the main checkout: `node kanban/land.mjs <slug> --message <file> --test "<command>"`. The test command is the full suite (`npm run test`) for compiler and target work, `npm run test:board` for board work ([testing](testing.md)). It rebases, tests, squashes onto the merge base (never onto `main` by name: a reset to a `main` that moved reverts what landed in between), appends the slug to `kanban/landed`, fast-forwards and pushes `main`, retries when another station landed first, removes the worktree and branch, and moves the ticket to Review.
4. If it stops (tests red, a rebase conflict, the user's uncommitted edits overlap), fix or report; never stash or touch their edits.
5. A landed ticket's frontmatter holds its landing commit, `commit: https://github.com/<owner>/<repo>/commit/<full sha>` (owner and repo from `origin`), which the bv board's `g` opens. Until `the-bv-board-opens-a-landed-ticket-s-commit-on-github` makes `claim.mjs review` write it, add it by hand in `.kanban` after `land.mjs` finishes (the sha: `git log -G'^<slug>$' --format=%H -1 origin/main -- kanban/landed`), and commit and push it (`ticket: <slug>`). A rejected ticket's fix replaces it with the newer commit.

## Limits
- One test process at a time across all worktrees, the main checkout included.
- Never push `t/*` branches unasked.
