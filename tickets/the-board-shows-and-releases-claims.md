---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/5ba41be8c7ddf8d86114ed3112b73ca483038043
---
# The board shows and releases claims

A claimed card shows its claim: the station, and whether it has gone stale
(`.kanban/claims/`, `loadClaims`, `claimTag`, `claimLine`, `KANBAN_STALE_HOURS`). Moving a card
into Active claims it for this station and out of it releases it (`claimByMove`). `u` releases
the claim under the cursor after a y/n (`releaseClaim`).

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
