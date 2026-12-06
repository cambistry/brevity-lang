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
