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

Another ticket blocks one only as a clear base dependency: its work builds on that one's code (the user, 2026-12-08). An unlanded Accepted or Review ticket is otherwise no reason to park: do the part that doesn't depend on it and ready it; a case that needs the other's fix goes on that ticket's branch.

Merge trouble is never "blocked" (the user, 2026-12-08): a rebase conflict, a red suite after a rebase, or `main` unable to catch up is mine to settle in the same pass. Resolve the conflict keeping both sides' intent; where they collide, the newest landed decision wins; say in chat what was resolved. When the main checkout can't catch up (the user's uncommitted edits), rebase the branch onto `origin/main` in its worktree instead of parking it. Only two of the user's decisions contradicting is a question, and then the ticket waits on that one question, not as "blocked" for its merge (`merge-trouble-isn-t-blocked`).
1. Add a `## Blocked` section to the ticket in `.kanban`, committed and pushed on `kanban` ([workflow](workflow.md)): what it waits on (the question, the options and my leaning; or the tickets, by slug), what's done, what's next. It must be enough to resume from cold, since my memory of the ticket won't survive compaction.
2. Commit on `t/<slug>` with the message `WIP: <slug>`. Standing-authorized, branch only. Never stash: stashes are shared across worktrees and invisible on the board.
3. For a question, ask in chat, naming the slug, and send a push notification.
4. Flag it blocked, `node kanban/claim.mjs block <slug>` (it stays in WIP, claimed), and start the next Queued ticket in a new worktree.

Never wait at a prompt while working the queue. Ask and move on.

## Rejected
A ticket the user rejects from Review goes to reJected (the `rejected` list), and its open `## Rejected` section (no `Answered by` line) says why; `--print` marks it `!rejected`. Read that before the fix. Its work is still on its branch, its worktree kept: fix it there and ready it again with `review.mjs`. A fix filed as its own ticket goes to Review with `review.mjs <fix> --answers <rejected-slug>`, which moves the rejected one back with it; `land.mjs` answers the section when it lands. (A ticket landed before review stayed on its branch keeps its `kanban/landed` line, and its fix's landing doesn't add it again.) Take it up as an unblocked ticket: after the active one, before any new Queued ticket.

## Unblocked
- When the user answers, write the answer into the ticket in `.kanban`, in place of `## Blocked`, as a decision. When the tickets it waited on have landed, drop the section and `git rebase main`.
- Finish the active ticket first (one ticket at a time). Then resume the unblocked one, before any new Queued ticket: `node kanban/claim.mjs unblock <slug>`.

## Self-review
Before readying, review the ticket's own diff (`git diff main...`) as I review anyone's, not from memory of the work. Readying waits until that review would say a plain "accept". "Accept with follow-up" means do the follow-up first, or file it and name it on the ticket.

**Why:** reviews kept coming back "accept, but fill this gap" (2026-12-08). Each gap was one the author could have caught.
1. **Each case the ticket names has a test.** Where codegen reads the change, the test is a runtime test on every target, not only a compile test.
2. **The general path.** Probe the same shape in its other places: handler and file level, a guard and a tail, positional and named args, the deferred path. Fix what's broken, or file it.
3. **No duplicate logic.** Before writing a helper, grep for one that exists, and reuse or extend it.
4. **No gap left only in prose.** Whatever the Done section admits is either fixed or a filed ticket it names.
5. **Clean-up:**
   - remove stale ticket sections;
   - fix lint-level issues: imports, dead code;
   - pick the test command for what changed: the board's tests too when `kanban/` changed.

## Review
1. If the ticket's file has uncommitted edits in `.kanban` (a Blocked section, a decision), commit and push them on `kanban` first.
2. Check the work is on the branch: everything committed in the worktree, and `git status --short` in the main checkout shows none of it. A shell `cd` that carried back to the main checkout once left a ticket's edits there.
3. From the main checkout: `node kanban/review.mjs <slug> --test "<command>"`. The test command is the full suite (`npm run test`): the scripts run only the board's tests (`npm run test:board`) when the branch changes only `kanban/` (and what no test reads). Work that changes the compiler and the board needs `--test "npm run test && npm run test:board"` ([testing](testing.md)). A test-only branch passes only its tests as `--test` ([testing](testing.md)). It brings `main` up to `origin/main`, rebases the branch onto it, runs the suite, pushes `t/<slug>` and moves the ticket to Review, its claim released. The worktree stays.
4. A rebase that conflicts, or a red suite, stops it: fix it in the worktree and run it again at once, never parking the ticket for it ([Blocked](#blocked)); never stash or touch the user's edits.

## Landing
An Accepted ticket, any station's (its branch is on origin), the top one first: `node kanban/land.mjs <slug> --message <file> --test "<command>"`, the message in a scratchpad file. It claims the ticket to land it, the one landing slot (exit 2: another station is landing; go on in the work order), takes the branch as origin has it (unless it resumes its own landing; commits here origin's hasn't stop it), brings `main` up, rebases the branch onto it locally and runs the full suite on it (always once; red, nothing lands; a test-only branch, only its tests, given as `--test`: [testing](testing.md)). Green, it squashes onto the merge base (never onto `main` by name: a reset to a `main` that moved reverts what landed in between) with the slug appended to `kanban/landed`, fast-forwards `main` to it and pushes `main`; a push refused because another station landed first goes round again (rebase, test, squash). `node kanban/claim.mjs accepted` first moves any Accepted ticket already on `main` (a `commit:`, no branch on origin) to Done, and lists the rest. It removes the branch, here and on origin, and the worktree, writes the landing commit's link in the ticket, and moves it to Done.
- The landing claim drops every station's refresh claims: each refresh stops at its next check, nothing pushed.
- A conflict or a red run keeps the landing claim: settle it and land again at once, the slot held.
- An obvious conflict (a neighbour's change beside the ticket's): resolve it in the worktree, commit, and land again; repeat until it lands.
- One that needs the user's input: a `## Blocked` section saying what, and the ticket flagged blocked ([Blocked](#blocked)); landing it again waits for the answer.

## Refresh
Second in the work order ([workflow](workflow.md)), and only while nothing is Accepted (a landing moves `main` again): `node kanban/refresh.mjs`, no test command (it picks the lighter tests itself: `test:js`, erlang or rust whole when their codegen changed and else the changed test files, opre's, the board's). A ticket in Review belongs to no station: it takes the first whose branch on origin is behind `main` and no other station refreshes, claims it, takes the branch as origin has it (a worktree made for it when this station has none, removed after), rebases it, tests it unless what `main` gained touches nothing a test reads, pushes it and releases the claim. One ticket a run. A conflict or a red run keeps the claim and the worktree: settle it there and run `refresh.mjs <slug>` again, or block it as above. A ticket in Review already on `main` (no branch on origin) needs no attention: refresh skips it, and it waits for acceptance; once accepted, `claim.mjs accepted` moves it to Done.

## Limits
- One test process at a time across all worktrees, the main checkout included.
- A `t/*` branch is pushed only by `review.mjs` and `refresh.mjs`.
- A landing or refresh claim quiet 30 minutes is taken over; `land.mjs` touches its claim each try.
