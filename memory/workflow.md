---
name: workflow
description: Commits, branching, tickets, pasteable text, notes/ discipline, memory location, lint, user style
metadata:
  type: feedback
---

## Commits and git
- **Never commit unless told to.** An earlier "commit" covers only that moment's work. "Proceed" after a review is not a commit signal.
- **"Commit" means commit now.** No tests or lint first; the user runs them. Look at the diff only to write the message.
- **Normal flow:** finish, full green ([testing](testing.md)), report, wait for acceptance.
- **Self-supervised run** (the user queued several tickets and said I'm self-supervising): per ticket, green > commit > next.
- **One ticket at a time, always,** even when tickets arrive together ("1. … 2. …"). Ticket 1 green > commit (if allowed) > only then ticket 2. Never stack two tickets in one tree.
- **Tickets go on branches, in worktrees** ([ticket_worktrees](ticket_worktrees.md)). Other work stays on `main`: don't branch it. Never push unasked, except as the ticket scripts do (standing-authorized): `kanban/review.mjs` and `kanban/refresh.mjs` push a ticket's `t/<slug>` branch, and `kanban/land.mjs` pushes `main` when it lands an Accepted ticket.

## Keep working
- Work until the task is done or a real blocker needs the user. The user decides session length and stopping points.
- No mid-task check-ins or progress summaries, and no "want me to keep going?". After a sub-step, go straight to the next.
- A passing question while I'm working (the queue, a ticket) doesn't stop the work: answer it, then carry on in the same turn. Never end a turn on the answer when work was under way.
- No throttling: never offer `/schedule`, propose wrapping up, shrink scope to finish sooner, or defer work that could happen now. Reduced output dressed up as care damages trust.
- The commit and test gates above still apply.

## Design conversations
- **A design conversation files no tickets.** When the user frames the work as design ("let's design", "conceptually", "before we build"), I don't file or push tickets, even ones the filing rule below would cover. Experiments are welcome: scratch runs outside the repo, to check a claim or try a shape. Bugs they turn up go in the note and in chat, with an offer to file them.

## Tickets and pasteables
- Tickets are `.kanban/tickets/<slug>.md`, on the `kanban` branch, open and finished alike (format and columns in `kanban/README.md`). A ticket's column lives only in `.kanban/lists/`, one slug per line. `main` holds only `kanban/landed`. Never hand over a draft to paste.
- **Filing a ticket.** When something should be a ticket, I file it myself, in `.kanban`, and choose its column:
  - **Inbox:** a feature or discussion that neither bears on nor blocks the Queued/WIP work, or a low-priority bug. Also every follow-up whose design is settled: Hopper and Plan are the user's to sort into, never mine. Except a ticket's own follow-ups (what its review left for later, or wanted and didn't get): those go to the top of To Do (2026-12-07). Inbox is the tickets no list holds, newest first: filing there writes the ticket file alone, no list line.
  - **Exterminate:** a medium- or high-priority bug that doesn't directly block ongoing work.
  - **To Do:** a feature, investigation or bug highly relevant to current work, or possibly blocking.
  - **Queued:** essential to current work, such as a split of a ticket or a blocking bug. It goes just ahead of the ticket it blocks or was split from. A bug blocking the ticket in WIP: that ticket is flagged blocked, and the bug starts next.
  - Outside Queued and Inbox, the line goes at the top of its column.
  - **Sync:** in `.kanban`, pull, write `tickets/<slug>.md` and its slug line in `lists/<column>`, commit both (`ticket: <slug>`) and push `kanban`, as for a board move. Nothing touches `main`. A ticket written without its list line shows as unfiled on the board until it has one. Standing-authorized for the new ticket's file and its one list line only.
  - Report it in chat in one line, naming the column: "Filed `<slug>` in Exterminate."
- **Ticket state is definitive only in `.kanban`,** on the `kanban` branch. Make every ticket change there (filing, editing, a `## Blocked` section, a decision), and commit and push it on `kanban` (`ticket: <slug>`), pulling first. Standing-authorized for the ticket being filed or worked, that file only. Stage files by name, never `git add -A` or a directory: other sessions leave uncommitted ticket edits in `.kanban`, and one swept up went out under my commit. Design that outlasts the ticket goes in `notes/` before it closes: a ticket's decisions are working notes, off `main`.
- Status moves with the work: WIP (the `active` status; not the `WIP:` commit prefix) when I start, flagged blocked (it stays in WIP, claimed: `.kanban/blocked`) while it waits and I've moved on to another ticket, Review as soon as I judge it done. Work in Review stays on its branch: `kanban/review.mjs` rebases it onto `main`, runs the full suite to green, pushes the branch so it can be reviewed, and moves the ticket ([ticket_worktrees](ticket_worktrees.md), Review). A ticket in Review belongs to no station: any station rebases it. It lands on `main` only once the user accepts it: `kanban/land.mjs` lands an Accepted ticket (rebased onto `main` locally, the full suite on it; green, the squash onto `main` with its slug in `kanban/landed`, and the push; a conflict is resolved and the cycle run again until it lands) and moves it to Done (Landing). `node kanban/claim.mjs accepted` moves an Accepted ticket already on `main` to Done. Review → Accepted is the user's decision, never mine. When the user accepts a ticket in chat ("accept", or "y" to a review), I make the move at once; I never leave an accepted ticket in Review for them to move. Won't Do is the user's call too.
- **Queued** (after To Do) is the user's work queue, in order. Take tickets from its top.
- **Settle now, defer the narrow part.** When a design question can be settled at once by taking a reasonable default and filing a ticket for the narrower decision behind it, that is a strong option: offer it, and when the user agrees, write the default into the ticket being worked and file the follow-up (e.g. `evaluate-path-derived-file-addresses`). It keeps the queue moving without improvising what's deferred.
- **Working the queue starts only when the user says so.** Tickets in Queued are not a signal to start: reworking or discussing tickets is never starting them.
- **Working the queue:** once told to start, while there is work, each ticket is: claimed > done to my satisfaction and green > readied with `kanban/review.mjs` (rebased, the full suite, the branch pushed, moved to Review) > the next.
- **The work order** (2026-12-06), checked between tickets, never mid-ticket (one test process at a time: a WIP ticket's run leaves no bandwidth for another), one ticket a pass and then from the top again. `node kanban/claim.mjs work` says which:
  1. **Land** the top Accepted ticket, while no other station lands: `kanban/land.mjs` (it claims the one landing slot; exit 2, another station lands: go on to 2). Conflicts resolved and the full suite rerun until it lands ([ticket_worktrees](ticket_worktrees.md), Landing).
  2. **Refresh** the first ticket in Review behind `main` that no other station refreshes: `kanban/refresh.mjs` (claimed while it runs; lighter tests than the full suite). Only while nothing is Accepted: a landing moves `main`, and every ticket in Review is behind it again. While another station lands, go on to 3. A landing claim drops every refresh claim; `refresh.mjs` checks its claim before its tests and before its push, and a dropped one stops it, nothing pushed (`dropped`): go on in the work order.
  3. **Resume** my ticket in WIP not flagged blocked.
  4. **Unblock** one of mine flagged blocked whose blocker has resolved (its questions answered on the ticket, the tickets it waited on landed), with no other of mine in WIP unflagged: `claim.mjs unblock <slug>` and resume it.
  5. **Take** the top of Queued.
- A ticket in Review already on `main` (landed before this flow: no `t/<slug>` on origin, a `commit:` in its front matter) needs nothing: it waits for acceptance like any other, and once accepted `claim.mjs accepted` moves it to Done. A ticket blocked on the user is parked, not waited on ([ticket_worktrees](ticket_worktrees.md)). Any question counts, not only design: scope, whether to land, what to defer. While working the queue, a turn never ends on a question to the user: park the ticket (Blocked section, `WIP:` commit, blocked flag, notification) and take the next one in the same turn. "Report and wait for acceptance" (Normal flow) doesn't apply here. That is standing authorization to commit each one. Always do it carefully: a ticket's design questions go to the user, and the answers into the ticket, before its code.
- **Starting a ticket:** claim it, `node kanban/claim.mjs next` (the top Queued ticket no station claims; it prints the slug) or `node kanban/claim.mjs claim <slug>`. It moves the line to the bottom of WIP and pushes, so other stations see the claim. Exit 2 means another station holds it: take the next. A ticket the user moved to WIP on this station's board is already claimed for this station: it's mine as it is, with no claim to make. A station may hold several claims at once. A claim released (`claim.mjs release <slug>`) puts the ticket back in Queued, where it was, never left in WIP unclaimed. After each `WIP:` commit, `node kanban/claim.mjs touch <slug>`, so the claim doesn't go stale. For any other board move: move its line out of its current `.kanban/lists/<status>` file to the bottom of the new one, then, in `.kanban`, commit (message `order`), `git pull --rebase` and `git push origin kanban`, so other workstations see the move. Auto mode's safety check refuses a push unless the exact command matches an allow rule in `.claude/settings.local.json`. So run `cd .kanban`, the pull and the push as three separate Bash calls, with that exact text: never chained, never `git -C`, and one after another, never in one parallel batch (the push must wait to see the pull succeed). If the pull says "Cannot rebase onto multiple branches", the board app fetched at the same moment; run it again before pushing, never push past it. After pushing, check `origin/kanban` holds the move: an open board app can write its older lists back over it. Blocking is no move: `node kanban/claim.mjs block <slug>` flags it and `unblock <slug>` clears it, each pushing as a claim does ([ticket_worktrees](ticket_worktrees.md)). Moving to `review` is done by `kanban/review.mjs`. These pushes are standing-authorized; nothing else on `kanban` is.
- Order is the user's. Apart from that move, never edit `.kanban/lists/` unless asked. Read the board with `npm run board -- --print [status…]`.
- Pasteable text (messages, commit text) goes in a fenced code block, never `>` lines, because the markers come along on copy.

## notes/ and memory
- Design state goes in `notes/` as dated `topic-YYYY-MM-DD.md`. Memory holds pointers and working rules, never design content.
- `notes/` is design only: options, decision, reasons, open questions. Never git state, task status, to-dos or session narration. Report progress in chat.
- Memory lives in this repo's `memory/` (loaded via `CLAUDE.md` → `memory/MEMORY.md`). Write and update here only. The machine-local auto-memory `MEMORY.md` is one pointer line to this index, and on a new machine it needs only that line. (`autoMemoryDirectory` can't be set per repo; local memory once went stale across workstations.)
- Keep `MEMORY.md` an index of files. Add rules to the topic file they belong in, not as new index lines.

## Lint
- Own every lint error the user reports. Fix it; never argue about where it came from.

## User
- Prefers terse, precise writing. "First pass" means substantive, not exhaustive.
- Tensile is a separate CLI for Brevity with an HTML UI. It catches problems tests miss, and it is not in this repo.
- The board's live development is in `kanban/bv` (2026-12-02). `kanban/board.mjs` is kept only as a fallback while the bv board settles: no new features there, and it doesn't adopt the bv board's behaviours.
- `~/code/kulakanban` (2026-12-02) runs a copy of `kanban/` (the scripts, `bv` without its tests) on this checkout's `opre`, by a relative path from outside the repo. Board fixes land here and are copied there; a change to `opre` or to how the board finds `.kanban` can break it. Its columns file is its own `.kanban/columns` (2026-12-05, bfccc9da).
