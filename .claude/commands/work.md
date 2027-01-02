---
description: Work the ticket cycle: land Accepted, resume WIP, take from Queued, refresh Review
argument-hint: "[accepted | wip | queued]"
---

Work the board's tickets for the user. Arguments: `$ARGUMENTS`

This command is the user's word to start, and it is a self-supervised run: each ticket is
committed on its branch, readied and left, with no report-and-wait between tickets. A turn never
ends on a question to the user: park the ticket ([Parking](#parking-a-ticket)) and take the next
in the same turn. Commit, test and filing rules are memory's (memory/workflow.md,
memory/testing.md); this file is the cycle and each step's procedure.

## Which work

| Arguments | Steps of the work order | Stops when |
|---|---|---|
| none | 1 to 4, the whole order | `claim.mjs work` prints nothing |
| `accepted` | 1 alone | nothing Accepted is left to land, or another station holds the landing slot |
| `wip` | 2 | this station has no ticket in WIP: each is readied or set aside |
| `queued` | 2, then 3 | this station's WIP is as for `wip`, and Queued has no ticket to take |

Anything else: name the variants and stop. A variant never does a step outside its row: `wip`
and `queued` land and refresh nothing; `accepted` touches no ticket in WIP or Queued.

## The work order

Checked between tickets, never mid-ticket (one test process at a time: a WIP ticket's run leaves
no bandwidth for another). One ticket a pass, then from the top again.
`node kanban/claim.mjs work` says which, as `land|resume|queued|refresh <slug>`; under a
variant, take only the lines of its steps (read the board for a step `work` didn't reach:
`npm run board -- --print accepted active queued`).

1. **Land** the top Accepted ticket, while no other station lands ([Landing](#landing)).
   `node kanban/claim.mjs accepted` first: it moves to Done each Accepted ticket already on
   `main`, and lists the rest.
2. **Resume** this station's ticket in WIP.
3. **Take** the top of Queued that waits on nothing and isn't assigned to another station
   ([Starting a ticket](#starting-a-ticket)): one blocked, paused or coming after others is
   passed by until it waits on nothing ([Unblocking](#unblocking)).
4. **Refresh** the first ticket in Review behind `main` that no other station refreshes
   ([Refreshing](#refreshing)), when there's nothing to resume or take. Only while
   nothing is Accepted: a landing moves `main`, and every ticket in Review is behind it again.

Then, per ticket: claimed > done and green > self-reviewed > readied with `kanban/review.mjs` >
the next. One ticket at a time, never two in one tree.

- A ticket in Review already on `main` (no `t/<slug>` on origin, a landing `commit:` in its front matter)
  needs nothing: it waits for acceptance, and once accepted `claim.mjs accepted` moves it to Done.
- A rejected ticket (the `rejected` list) is taken up after the active ticket, before any new
  Queued one ([Rejected](#rejected)).
- Review → Accepted and Won't Do are the user's moves, never made here.
- **A worktree is kept here only while its ticket is in WIP** (2026-12-22). Leaving WIP (readied,
  parked), its branch is on origin and its worktree and local `t/<slug>` are removed; it comes back
  from origin when the ticket is worked again. The scripts don't remove it yet (`readying-and-parking-remove-the-ticket-s-worktree`):
  once one has pushed, `git worktree remove .worktrees/<slug>` and `git branch -D t/<slug>`.
- A ticket in Won't Do keeps no branch (2026-12-22): when it's met there,
  `node kanban/claim.mjs dropped <slug>` deletes its worktree, its local `t/<slug>` and its
  `t/<slug>` on origin, and takes out its `branch:` in the same push, as a landing does a landed
  one's. Except one merged into another ticket that names its branch under `## Branches to draw on`
  (2026-12-29): that branch stays on origin until the other ticket lands, then goes with it,
  by `dropped` of each slug drawn on, once the landing is pushed.

## Starting a ticket

Every ticket is worked on its own branch, in a worktree under `.worktrees/`. The main checkout
stays on `main` for the user's design sessions: never switched off `main`, never edited for
ticket work. (Tickets sometimes need the user while they're away: a parked branch lets the queue
move on, and a separate worktree keeps ticket work out of the tree other sessions use.)

1. **Claim it:** `node kanban/claim.mjs next` (the top Queued ticket no station claims, that
   waits on nothing and isn't assigned to another; it prints the slug) or
   `node kanban/claim.mjs claim <slug>`. It moves the line to the bottom of WIP and pushes.
   Exit 2: another station holds it, it's assigned to another (`assigned:` in its front
   matter, the user's), or it waits; take the next. A claim is a process claim: it holds only
   in WIP, and goes when the ticket leaves. An assignment stays in every column until the
   ticket is Accepted. A ticket the user moved to WIP on
   this station's board is claimed already. A station may hold several claims. A claim released
   (`claim.mjs release <slug>`) puts the ticket back at the top of Queued, its assignment kept,
   never left in WIP unclaimed: a claim is its ticket's being in WIP. The one exception is a parent
   (`children:` in its front matter, kanban/README.md): never claimed, it follows its children
   into WIP and out to Done, and `next` and `work` pass it by.
2. **The worktree,** from the main checkout: `node kanban/claim.mjs begin <slug>`
   (standing-authorized). It makes `.worktrees/<slug>` on `t/<slug>` (from `main`; for a ticket
   set aside with its work pushed, from `origin/t/<slug>`), links `node_modules`, pushes the
   branch to origin and names it in the ticket's `branch:`, so the board's `g` opens it from the
   start; it prints the worktree's path. A branch taken from origin is rebased on `main` in it
   (`git rebase main`).
   - Its builds are every checkout's, in the main checkout's `.cache/` (src/build_root.js), found
     from any worktree: the rust cache, keyed by a hash of the generated Rust, and the test
     workers' cargo and erlang workspaces, which the machine's test lock keeps to one run.
   - Entries built in a worktree record its test paths: removing the worktree makes the sweep
     drop them, and `main` rebuilds those tests after landing. Expected. If Rust results are
     inexplicable, suspect the shared cache and ask.
3. **Design questions first:** a ticket's design questions go to the user, and the answers into
   the ticket, before its code. One a sensible default settles is settled: the default written
   into the ticket, the narrower decision filed as a follow-up. One it can't: park the ticket.
   **Central design takes no defaults** (2026-12-19): addressing, the wire, the namespace, what an
   actor or a file is. Every question there, a ticket's reading of its note included, goes to
   the user before code; a default taken there once had to be walked back.
4. **Work, test and commit inside `.worktrees/<slug>`.** Name it in every command
   (`cd .worktrees/<slug> && …`) rather than trusting a carried `cd`. From a worktree, the ticket
   is `../../.kanban/tickets/<slug>.md`; ticket text and board moves happen in `.kanban`
   (memory/workflow.md).
5. After each `WIP:` commit, `node kanban/claim.mjs touch <slug>`, so the claim doesn't go stale.

## Parking a ticket

WIP holds only the tickets being worked. A ticket that waits is set aside, out of WIP: on a
question for the user that a sensible default can't settle, on other tickets that must land
first, or paused. Any question counts, not only design: scope, whether to land, what to defer.

Why it waits is in its front matter, beside its column (`kanban/claim.mjs`):
- `blocked: design`: it needs the user's input (`claim.mjs block <slug>`).
- `blocked: paused`: set aside by a process choice or the user's word, not otherwise blocked
  (`claim.mjs block <slug> paused`).
- `after: a, b`: it waits on those tickets landing (`claim.mjs after <slug> a b`). Each
  landing clears its own slug.

A ticket can be both blocked and waiting. On the board, the tag says why it's blocked, in red (`design`,
`paused`), and a bold `!` bullet that it comes after others, the `!` red in Queued while one of them
won't land before it's reached.

1. A `## Blocked` section on the ticket in `.kanban`, committed and pushed on `kanban`: what it
   waits on (the question, the options and the leaning; or the tickets, by slug), what's done,
   what's next. Enough to resume from cold, on any station: memory of the ticket won't survive
   compaction, and its claim goes.
2. Work on its branch worth keeping: commit it on `t/<slug>` as `WIP: <slug>`. None worth
   keeping: discard it in the worktree. Never stash: stashes are shared across worktrees and
   invisible on the board. A worktree with work not committed stops step 4.
3. For a question: ask in chat, naming the slug, and send a push notification.
4. `node kanban/claim.mjs block <slug>` for a question (`paused` after it for a pause),
   `after <slug> <dep>…` for tickets it waits on. It goes to the top of Queued, its claim
   released, its assignment kept. Its branch, with commits beyond `main`, is pushed to origin
   (standing-authorized), named in its `branch:`; then its worktree goes (WIP only, above). With none, the
   worktree and branch are removed, here and on origin, and its `branch:` goes. `--drop` removes them even with commits, for work not worth
   keeping. Then on in the work order.

**Merge trouble is never "blocked"** (2026-12-08): a rebase conflict, a red suite after a rebase,
or `main` unable to catch up is settled in the same pass. Resolve the conflict keeping both
sides' intent; where they collide, the newest landed decision wins; say in chat what was
resolved. The scripts rebase onto `origin/main` in the ticket's worktree, so the main checkout's
state (the user's uncommitted edits, a checkout off `main`) stops none of them; its `main` is
brought up when it can be. A conflict leaves the rebase in progress in the worktree, its files
named: resolve them there, `git rebase --continue`, and run the script again. Only two of the user's decisions contradicting is a
question, and then the ticket waits on that one question.

## Unblocking

A ticket set aside waits in Queued, where the user may move it anywhere, and is taken again as
any Queued ticket is once it waits on nothing: its `blocked` cleared, its `after` gone
(each landing clears its own).
- The user answers in chat, or clears `blocked` on the board (`b`): write the answer into the
  ticket in `.kanban`, in place of `## Blocked`, as a decision, and `claim.mjs unblock <slug>`
  when it's still blocked. Read the whole ticket file first: the user answers anywhere in it (a
  `## Response to blocker` under the Blocked section).
- The tickets it waited on landed: drop the section when it's taken again.

## Rejected

A ticket the user rejects from Review goes to the `rejected` list, and its open `## Rejected`
section (no `Answered by` line) says why; `--print` marks it `!rejected`. Read that before the
fix. Its work is on its branch on origin: a worktree from it ([Starting a ticket](#starting-a-ticket)),
the fix there, and `review.mjs` again. A fix filed as its own ticket goes to Review with
`review.mjs <fix> --answers <rejected-slug>`, which moves the rejected one back with it;
`land.mjs` answers the section when it lands.

## Self-review

Before readying, review the ticket's own diff (`git diff main...`) as anyone's is reviewed, not
from memory of the work. Readying waits until that review would say a plain "accept". "Accept
with follow-up" means do the follow-up first, or file it (the top of To Do) and name it on the
ticket. (Reviews kept coming back "accept, but fill this gap", each one the author could have
caught; the send-backs cost a cycle each.)

1. **Each case the ticket names has a test.** Where codegen reads the change, a runtime test on
   every target, not only a compile test.
2. **The review probe, run here: required.** The probing `/review` does
   (.claude/commands/review.md, "Probing it"), done on the ticket's own branch before readying,
   never left to the reviewer. The same shape in each of its other places: handler and file
   level, a class's function, a lambda; bare, named and as a function's whole value; a typed name
   and an untyped bind; a guard (`if … { return … }`) and a tail; positional and named args; the
   deferred path.
   - Compiled on js, erlang and rust, on the branch and on `main` (a scratch worktree of `main`).
   - Run, js and erlang at least, wherever compiling can't settle it: what a shape replies,
     its `ty` tags included, not only that it compiles. A shape that went from an error on `main`
     to compiling on the branch is always run.
   - Each failure fixed on the branch, or filed (a gap `main` has too) and named on the ticket. A
     shape `main` compiles and the branch refuses or replies wrongly is a regression: fixed, never
     filed.
   - The results go in the ticket's Done section as a `### Probed` table: each shape, `main`
     beside the branch, per target, and what wasn't probed. No table, no readying.
3. **No duplicate logic.** Before writing a helper, grep for one that exists, and reuse or extend
   it.
4. **No gap left only in prose.** Whatever the Done section admits is either fixed or a filed
   ticket it names.
5. **Clean-up:** stale ticket sections removed; lint-level issues fixed (imports, dead code); the
   test command picked for what changed, the board's tests too when `kanban/` changed; no commit
   on the branch that isn't the ticket's.

## Readying for Review

1. The self-review done, its `### Probed` table in the ticket's Done section
   ([Self-review](#self-review)). A ticket without one doesn't go to Review.
2. Uncommitted edits to the ticket's file in `.kanban` (a Blocked section, a decision): commit
   and push them on `kanban` first.
3. The work is on the branch: everything committed in the worktree, and `git status --short` in
   the main checkout shows none of it. (A `cd` that carried back to the main checkout once left a
   ticket's edits there.)
4. From the main checkout: `node kanban/review.mjs <slug> --test "<command>"`.
   - The full suite, `npm run test`, for compiler and target work: it runs the board's tests too,
     building the board on every target. A branch changing only `kanban/` runs the board's tests
     alone, chosen by the script.
   - A test-only branch: only its tests, on every project that runs them (memory/testing.md).

   It rebases the branch onto `origin/main`, runs the tests, pushes
   `t/<slug>` and moves the ticket to Review, its claim released. Then its worktree goes (WIP only, above).
5. A conflict or a red run stops it, nothing pushed: settle it in the worktree (a conflict
   mid-rebase, above) and run it again at once. Never stash or touch the user's edits.

## Landing

An Accepted ticket, any station's, the top one first:

```
node kanban/land.mjs <slug> --message <file> --test "<command>"
```

All of Accepted at once, tested together once: `/land-all` (`.claude/commands/land-all.md`).

The message is in a scratchpad file; the test command is chosen as for readying. A ticket the user
sends straight to `main` on a green `review.mjs` run (2026-12-09) lands with `--test true` when
`main` hasn't moved since that run: the suite isn't run twice on the same tree.

- It claims the one landing slot. Exit 2: another station lands; go on in the work order (under
  `accepted`: say so and stop).
- It takes the branch as origin has it, brings `main` up, rebases the branch locally and runs the
  suite on it, always once. Red, nothing lands. Green, it squashes onto the merge base with the
  slug appended to `kanban/landed`, fast-forwards `main`, pushes `main`, removes the branch (here
  and on origin) and the worktree, writes the landing commit's link in the ticket in place of its
  `branch:` and moves it to
  Done. A push refused because another station landed first goes round again by itself.
- The landing claim drops every station's refresh claims.
- A conflict or a red run keeps the landing claim: settle it and land again at once, the slot
  held. An obvious conflict (a neighbour's change beside the ticket's): resolve it in the
  worktree, `git rebase --continue`, land again; repeat until it lands.
- One that needs the user's input: a `## Blocked` section saying what, the ticket
  `blocked: design` (`claim.mjs block`); landing it again waits for the answer.

## Refreshing

`node kanban/refresh.mjs`, no test command: it picks the lighter tests itself. It takes the first
ticket in Review whose branch on origin is behind `main` and that no other station refreshes,
claims it, takes the branch as origin has it (in a worktree made for it when this station has
none, removed after), rebases, tests, pushes and releases the claim. One ticket a run.

- A landing claim drops its claim: it checks before its tests and before its push, and a dropped
  one stops it, nothing pushed (`dropped`). Go on in the work order.
- A conflict or a red run keeps the claim and the worktree: settle it there and run
  `refresh.mjs <slug>` again.

## Limits

- One test process at a time across all worktrees, the main checkout included. If the user says
  they're running the suite, start none.
- A `t/*` branch is pushed only by `review.mjs` and `refresh.mjs`; `main` only by `land.mjs`.
- A landing or refresh claim quiet 30 minutes is taken over; `land.mjs` touches its claim each
  try.
- Never throttled: no check-ins between tickets, no wrapping up early, no scope shrunk to finish
  sooner.

## The end

When the row's stop condition holds, report once: each ticket landed, refreshed, readied or
parked, in a line apiece with its slug; each question still open, with its slug; and what stopped
the run.
