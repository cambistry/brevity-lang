---
created: 2026-12-07
---
# Design: board sync among peers, the hub one of them

Notes (2026-12-07, the newest first): `notes/board-peers-2026-12-07.md`,
`notes/board-sync-in-brevity-2026-12-07.md`, `notes/board-sync-hub-2026-12-07.md`. A first pass at
step 2 of `the-board-coordinates-over-a-hub-not-a-git-branch`, unsigned, with accounts on the hub.

Today: stations sync the board through the `kanban` branch on GitHub. The board's windows on one
computer share `.kanban`'s files, which every window watches.

Decided (the user, 2026-12-07):
- The hub is a peer that specializes in propagating state, not the stations' parent. It runs on
  Cloudflare Durable Objects. A board and the hub each subscribe to the other's state.
- The station's state is its files. Boards on one computer sync through them and need no links to
  each other. Every board links the files to the hub: nothing is elected.
- The hub settles conflicts by sequencing each key's versions: a client edit names the version it
  was based on, and the first to reach the hub wins.
- The circularity guard is the merge, with a write made only when something changes: an echo
  changes nothing and stops.

Want, settled before building:
- The state's shape: per-key entries, a card's place as its own register, claims and releases.
- How a board first meets the hub: its address from config, then the hub subscribing back.
- What a link does when it goes down and comes back up: subscribe again, so the first reply is the
  catch-up.
- The opre gaps the notes list: addresses leaving a host as file paths, no inbound routing past
  the root, no link between hosts.

This phase (the user, 2026-12-07): pure Brevity and core types, compound data as tuples, no
library. Find the mechanical gaps and fill them at the language level first. Packaging (a
`Peer[T]`, `design-a-shared-type-namespace-across-peers`) comes after.

First modelled by `model-client-hub-sync-in-a-test-suite`.
