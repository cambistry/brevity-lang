---
created: 2026-12-05
---
# The board should coordinate over a hub, not a git branch

The design: `notes/decentralized-board-2026-12-06.md` (the user, 2026-12-05/06).

Expect: the board's state held by its nodes, signed moves among peers, GitHub keeping code,
acceptance and landing, participation detected from GitHub, and a hub (a Durable Object per project)
that only onboards and queues.

Expect: in order, after `a-ticket-takes-several-attempts`,
1. The board's storage behind one interface (`claim.mjs`, `review.mjs`, `land.mjs`,
   `refresh.mjs`, the bv model's `sync.bv`; `~/code/kulakanban` runs the same scripts).
2. A peer backend: signed moves among nodes, the hub a Durable Object, first used by this
   cluster's stations.
3. Capabilities from GitHub in place of the rules the scripts and `memory/` enforce.
4. Discovery, a second project, then outside contributors.

Likely split into tickets of its own as each starts. The note's Open section lists what's still
to settle.
