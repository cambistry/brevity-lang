---
name: workflow description: Commits, branching, tickets, pasteable text, notes/ discipline, memory location, lint, user style metadata: type: feedback
---

## Commits and git
- **Never commit unless told to.** An earlier "commit" covers only that moment's work. "Proceed" after a review is not a commit signal.
  - **The exception, a note a ticket cites** (2026-12-28): before pushing a ticket that cites a note in `notes/` not committed, or committed and not pushed, commit that note on `main`, that file only, and push `main`. A note on a ticket's branch goes with its branch. Standing-authorized; other uncommitted notes stay as they are.
- **"Commit" means commit now.** No tests or lint first; the user runs them. Look at the diff only to write the message.
- **Normal flow:** finish, full green ([testing](testing.md)), report, wait for acceptance.
- **Self-supervised run** (`/work`, or the user queued several tickets and said I'm self-supervising): per ticket, green > commit > next.
- **One ticket at a time, always,** even when tickets arrive together ("1. … 2. …"). Ticket 1 green > commit (if allowed) > only then ticket 2. Never stack two tickets in one tree.
- **Tickets go on branches, in worktrees** under `.worktrees/`; the main checkout stays on `main`, never switched off it or edited for ticket work. Other work (notes, memory, a quick fix asked in chat) stays on `main`: don't branch it. Never push unasked, except as the ticket scripts do (standing-authorized): `kanban/review.mjs` and `kanban/refresh.mjs` push a ticket's `t/<slug>` branch, as does `kanban/claim.mjs` setting aside one with work on it, and `kanban/land.mjs` pushes `main` when it lands an Accepted ticket, deleting its branch on origin. A Won't Do ticket's `t/<slug>` on origin is deleted too (2026-12-22, `/work`).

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
- **A ticket says what it is** (the user, 2026-12-28; `kanban/README.md`, Bugs and features): a bug's title starts `Fix:` and states the problem; a feature's never reads as today's behaviour. In the body, current behaviour stands under `Problem:` (a bug) or `Today:` (a feature), desired behaviour under `Expect:`, never `Want:`. Send-back and follow-up findings too.
- **Filing a ticket.** When something should be a ticket, I file it myself, in `.kanban`, and choose its column:
  - **Inbox:** a feature or discussion that neither bears on nor blocks the Queued/WIP work. Also every follow-up whose design is settled: Hopper and Plan are the user's to sort into, never mine. Except a ticket's own follow-ups (what its review left for later, or wanted and didn't get): those go to the top of To Do (2026-12-07). Inbox is the tickets no list holds, newest first: filing there writes the ticket file alone, no list line.
  - **Exterminate:** every bug (a `Fix:` ticket), whatever its priority and a follow-up's included, unless it blocks ongoing work (Queued) or there's a compelling reason not to address it soon: its fix waits on a design decision, or on something outside our hands (the user, 2026-12-29).
  - **To Do:** a feature or investigation highly relevant to current work, or possibly blocking.
  - **Queued:** essential to current work, such as a split of a ticket or a blocking bug. It goes just ahead of the ticket it blocks or was split from. A bug blocking the ticket in WIP: that ticket comes `after` it, and the bug starts next.
  - Outside Queued and Inbox, the line goes at the top of its column.
  - **Sync:** in `.kanban`, pull, write `tickets/<slug>.md` and its slug line in `lists/<column>`, commit both (`ticket: <slug>`) and push `kanban`, as for a board move. Nothing touches `main`. A ticket written without its list line shows as unfiled on the board until it has one. Standing-authorized for the new ticket's file and its one list line only.
  - Report it in chat in one line, naming the column: "Filed `<slug>` in Exterminate."
- **Ticket state is definitive only in `.kanban`,** on the `kanban` branch. Make every ticket change there (filing, editing, a `## Blocked` section, a decision), and commit and push it on `kanban` (`ticket: <slug>`), pulling first. Standing-authorized for the ticket being filed or worked, that file only. Stage files by name, never `git add -A` or a directory: other sessions leave uncommitted ticket edits in `.kanban`, and one swept up went out under my commit. Design that outlasts the ticket goes in `notes/` before it closes: a ticket's decisions are working notes, off `main`.
- **Ticket work is `/work`** (`.claude/commands/work.md`): the work order (land Accepted, resume WIP, take from Queued, refresh Review), claiming, the worktree, parking a blocked ticket, self-review, readying, landing and refreshing. That file is the one place for the procedure. Read it before any ticket work when its text isn't in context: a ticket asked for in chat, a run resumed after compaction. A new rule about the cycle goes there, not here.
- **A parent's children can share its one branch** (the user, 2026-12-29): `/parent <slug or title>` (`.claude/commands/parent.md`) works them on `t/<parent>`, one commit a child, each readied to Review in turn, all landed together. Only the parent links the branch. That file is the procedure.
- **Working the queue starts only when the user says so** (`/work`, or in words). Tickets in Queued are not a signal to start: reworking or discussing tickets is never starting them. **Queued** (after To Do) is the user's work queue, in order.
- Status moves with the work: WIP (the `active` status; not the `WIP:` commit prefix) when I start, set aside to Queued while it waits (front matter `blocked`, `after`; its claim released, its assignment kept), Review as soon as I judge it done, by `kanban/review.mjs`. Work in Review stays on its branch and belongs to no station. It lands on `main` only once the user accepts it. Review → Accepted is the user's decision, never mine. When the user accepts a ticket in chat ("accept", or "y" to a review), I make the move at once; I never leave an accepted ticket in Review for them to move. Won't Do is the user's call too.
- **A published claim is being in WIP** (the user, 2026-12-22). `claim.mjs claim` moves the ticket into WIP from whatever column holds it; `release` moves one in WIP to the top of Queued. Neither touches `assigned`. When WIP work stops, release it (or `block`/`after`, or readying): never a ticket left in WIP unclaimed, but a parent (`children:`), which is never claimed and follows its children (kanban/README.md).
- **Settle now, defer the narrow part.** When a design question can be settled at once by taking a reasonable default and filing a ticket for the narrower decision behind it, that is a strong option: offer it, and when the user agrees, write the default into the ticket being worked and file the follow-up (e.g. `evaluate-path-derived-file-addresses`). It keeps the queue moving without improvising what's deferred.
- **A board move** (other than a claim, a block or readying, which the scripts make): move the ticket's line out of its current `.kanban/lists/<status>` file to the bottom of the new one, then, in `.kanban`, commit (message `order`), `git pull --rebase` and `git push origin kanban`, so other workstations see the move. Auto mode's safety check refuses a push unless the exact command matches an allow rule in `.claude/settings.local.json`. So run `cd .kanban`, the pull and the push as three separate Bash calls, with that exact text: never chained, never `git -C`, and one after another, never in one parallel batch (the push must wait to see the pull succeed). If the pull says "Cannot rebase onto multiple branches", the board app fetched at the same moment; run it again before pushing, never push past it. After pushing, check `origin/kanban` holds the move: an open board app can write its older lists back over it. These pushes are standing-authorized; nothing else on `kanban` is.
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
- `~/code/kulakanban` (2026-12-02) runs a copy of `kanban/` (the scripts, `bv` without its tests) on this checkout's `wire`, by a relative path from outside the repo. Board fixes land here and are copied there; a change to `wire` or to how the board finds `.kanban` can break it. Its columns file is its own `.kanban/columns` (2026-12-05, bfccc9da).
