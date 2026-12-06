---
created: 2026-12-06
---
# A ticket takes several attempts

From `the-board-coordinates-over-a-hub-not-a-git-branch` (the user, 2026-12-06): a station may
attempt a ticket another station is working, or one already in Review, in the permissioned
context too. The git board can have it before any hub.

Want:
- A claim per attempt (`.kanban/claims/<slug>/<station>`, or the like), each with its own state:
  working, in review (its branch pushed, `t/<slug>-<station>` or the like), superseded.
- `claim.mjs attempt <slug>`: join a held ticket as another attempt. `claim.mjs next` still skips
  held tickets; attempting alongside is deliberate. The bv board gets a key for it.
- The card shows its attempts, the primary first (the first claim, for now), the rest as a count.
- The column follows the furthest attempt (to settle: or the primary's).
- Landing one attempt supersedes the rest: their claims released, their branches left for their
  stations to drop.
- The ticket forks per attempt (the user, 2026-12-06): `tickets/<slug>.md` stays the base
  (problem, Want, decisions about the problem); `tickets/<slug>/<station>.md` holds each
  attempt's annotations (Blocked, its questions and answers, scope as built). Separate files, so
  attempts never conflict. An answer about the problem goes up to the base; landing merges the
  winner's notes into the base; superseded attempts keep theirs. The peek shows the base and the
  selected attempt. The workflow's rules for where ticket edits go (`memory/`) follow.
