---
name: ticket_worktrees
description: Every ticket gets a branch in its own worktree; a blocked ticket is parked there and the queue moves on
metadata:
  type: feedback
---

Every ticket I start is worked on its own branch, in a worktree under `.worktrees/`. The main checkout stays on `main` for the user's design and workflow sessions: I never switch it off `main` or edit it for ticket work. Non-ticket work (notes, memory, a quick fix asked in chat) stays on `main` as before.

**Why:** tickets sometimes need the user while they're away or asleep. A parked branch lets the queue move on without a question blocking the session, and a separate worktree keeps ticket work out of the tree the user's other sessions use.

## Starting a ticket
- From the main checkout: `git worktree add .worktrees/<slug> -b t/<slug> main`.
- Link the shared caches into it: `ln -s ../../node_modules .worktrees/<slug>/node_modules` and `ln -s ../../../rust/cache .worktrees/<slug>/rust/cache`. The cache is keyed by a hash of the generated Rust, so sharing it is safe.
- Clone the cargo workspaces, don't link them: `cp -cR rust/w* .worktrees/<slug>/rust/` (APFS copy-on-write: instant, no disk until written). They hold the compiled dependencies, so the worktree skips a dependency build per worker. A clone shares no mutable state, so even an accidental parallel run can't poison another tree.
- Entries built in a worktree record its test paths, so removing the worktree makes the sweep drop them, and `main` rebuilds those tests after landing. Expected; not a fault. If Rust results are inexplicable, suspect the shared cache and ask.
- Copy the main checkout's `rust/src/main.rs` into the worktree's `rust/src/` (it's gitignored). Without it, cargo in `rust/w*` fails to parse the parent `rust/Cargo.toml` ("no targets specified").
- Work, test and commit inside `.worktrees/<slug>`. Name it in every command (`cd .worktrees/<slug> && …`) rather than trusting a carried `cd`.
- Board moves happen as before, in `.kanban` from the main checkout ([workflow](workflow.md)).

## Blocked
A ticket is blocked when I move on to another ticket while it waits: on a design question for the user that a sensible default can't settle, or on other tickets that must land first.
1. Add a `## Blocked` section to the ticket in the main checkout ([workflow](workflow.md)): what it waits on (the question, the options and my leaning; or the tickets, by slug), what's done, what's next. It must be enough to resume from cold, since my memory of the ticket won't survive compaction.
2. Commit on `t/<slug>` with the message `WIP: <slug>`. Standing-authorized, branch only. Never stash: stashes are shared across worktrees and invisible on the board.
3. For a question, ask in chat, naming the slug, and send a push notification.
4. Move its board line to the bottom of Blocked ([workflow](workflow.md)), and start the next Queued ticket in a new worktree.

Never wait at a prompt while working the queue. Ask and move on.

## Rejected
A ticket the user rejects from Review goes to Blocked / Rejected (the `blocked` list), and its file stays in `kanban/finished/`. Its fix is a follow-up ticket, or reopening it; when the fix lands, the rejected ticket returns to Review in the same commit (its file is already in `finished/`). Take it up as an unblocked ticket: after the active one, before any new Queued ticket.

## Unblocked
- When the user answers, write the answer into the ticket in the main checkout, in place of `## Blocked`, as a decision. When the tickets it waited on have landed, drop the section and `git rebase main`.
- Finish the active ticket first (one ticket at a time). Then resume the unblocked one, before any new Queued ticket: move its line from Blocked to the bottom of Active.

## Landing
1. If the ticket's file has uncommitted edits in the main checkout (a Blocked section, a decision), commit that one file on `main` first (`git commit -m "ticket: <slug>" -- kanban/tickets/<slug>.md`). Standing-authorized, that file only; never anything else of the user's. The branch's `git mv` then renames the committed text.
2. In the worktree: `git rebase main`, then full green ([testing](testing.md)) on the rebased branch. The ticket's `git mv` to `kanban/finished/` is in the branch's final commit.
3. Squash the `WIP:` commits into the ticket's commit, so `main` gets one commit per ticket. Squash onto the commit the branch was rebased on (`git reset --soft $(git merge-base HEAD main)`), never onto `main` by name: if `main` moved after the rebase, a reset to it makes the commit revert whatever landed in between. That once reverted the user's notes, memory and ticket edits on `main`.
4. Before merging, check the work is in the commit: `git show --stat t/<slug>` lists the code and tests, and `git status --short` in the main checkout shows none of them. A shell `cd` that carried back to the main checkout once left a ticket's edits there, and the landed commit held only the ticket's move.
5. From the main checkout: `git merge --ff-only t/<slug>`. If git refuses because the user's uncommitted edits overlap, leave it ready and say so. Never stash or touch their edits.
6. `git worktree remove .worktrees/<slug>`, `git branch -d t/<slug>`, then move the board line to Review.

## Limits
- One test process at a time across all worktrees, the main checkout included.
- Never push `t/*` branches unasked.
