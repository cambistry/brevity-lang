# Board sync with a hub peer — 2026-12-07

Decided with the user, 2026-12-07, except where marked leaning or open. A step on the path of
`decentralized-board-2026-12-06.md` (its step 3) without its signatures: stations sync the board
through an Plover peer on Cloudflare Durable Objects in place of the `kanban` branch. That note's
decisions stand. Not implemented. How peers sync, and what crosses between them, is
`peers-and-types-2026-12-07.md`.

## Starting points

- The hub runs on Durable Objects and is an Plover message queue. Workstations have accounts on it,
  checked at connect. There's no per-message authentication yet.
- A workstation registers its address and handle with the hub, so that workstations can message
  each other through it.
- Multi-node sync is modelled and tested locally first, to expose language gaps.

## The board's peers

- **A station is the peer the hub sees,** and the hub is a peer like it
  (`peers-and-types-2026-12-07.md`). A station and the hub each subscribe to the other's state.
- **A card's place is a register of its own,** (column, position key), with fractional position
  keys, so moves of different cards never conflict and a list is a query (leaning).
- **A Claude session is an instance under the station** (`mbp3:session:7`), so a claim can name
  the session that holds it (leaning).

## One computer

- **Boards on one machine sync through the files.** Their state is `.kanban`, files that are cells
  written at once, and every board watches them through File and Dir. Local sync doesn't wait on
  the hub.
- **The files are the station's state.** A board is a view onto them, not a peer.
- **Every board links the files to the hub.** Writes to the files follow the join: made only on a
  change, on the version read (`write!(…, if: v)`), and on `conflict` read and merged again. They
  are repeatable, and conditional writes settle races, so nothing is elected: no lease, no daemon.

## The hub on Durable Objects (leaning)

One Durable Object per project. Its hibernatable WebSockets are the station connections; its
SQLite holds the directory (handle → account, connected, last seen) and the hub's state. It writes
a connection's station token itself, from its account, so a station can't send as another. Its
logic is a Brevity actor, run under plover for local tests and on the Worker through the js target.

## Open

- **Requests to an offline station:** held by the hub until it connects, and whether they expire.
- **A station that never comes back:** what the hub keeps of its state, and for how long.
- **The `kanban` branch:** kept as a snapshot and backup, or retired once the hub is trusted.
- **Accounts:** how a station gets one (a CLI command, or the maintainer).
