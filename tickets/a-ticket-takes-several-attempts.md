---
created: 2026-12-06
---
# A ticket should be able to take several attempts

The design: `notes/decentralized-board-2026-12-06.md`, "Tickets, attempts and tails" (the user,
2026-12-06).

Expect: a station may attempt a ticket another station is working, or one already in Review, in the
permissioned context too. The git board can have it before any hub.

Expect, in detail:
- A claim per attempt (`.kanban/claims/<slug>/<station>`, or the like), each with its own state:
  working, in review (its branch pushed, `t/<slug>-<station>` or the like), superseded.
- `claim.mjs attempt <slug>`: join a held ticket as another attempt. `claim.mjs next` still skips
  held tickets; attempting alongside is deliberate. The bv board gets a key for it.
- The card shows its attempts, the primary first (the first claim, for now), the rest as a count.
- The column follows the furthest attempt (to settle: or the primary's).
- Landing one attempt supersedes the rest: their claims released, their branches left for their
  stations to drop.
- The ticket stays one file, `tickets/<slug>.md` (problem, Expect, decisions about the problem),
  edited by any permissioned contributor. Each attempt adds a tail, its own markdown beside it
  (`tickets/<slug>/<station>-<n>.md`, keyed by attempt, so attempts never conflict): blockers, progress, questions and
  answers about its solution, its branch. Every tail is visible to every attempter (the user,
  2026-12-06): the peek shows the ticket and each tail, the selected one expanded, so parallel
  work cross-pollinates. Landing appends the winner's tail to the ticket; superseded tails stay
  readable. The workflow's rules (`memory/`) for Blocked sections and decisions move to the tail.
- A tail is its station's and its operator's (the user, 2026-12-06): the station writes its
  progress and questions, the operator answers design questions there; no one else writes in it.
  An answer about the problem goes in the ticket.
- A rejection closes the attempt: its tail read-only, its branch kept, the reason recorded as the
  maintainer's (beside the tail, not in it). A fix is a fresh attempt from the ticket, its tail
  linking the rejected one. This replaces today's reJected flow (a `## Rejected` section in the
  ticket, the fix on the same branch, `review.mjs --answers`).
