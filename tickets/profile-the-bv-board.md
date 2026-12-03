---
created: 2026-12-02
---
# Profile the bv board: where its time goes

The bv board (`opre run kanban/bv`) is noticeably less snappy than board.mjs (the user,
2026-12-02). Measure before changing anything:
- each key's time from keypress to paint, for a cursor move, a grab and drop, and startup;
- the messages each sends, by actor and op;
- the file reads and hashes one write costs (opre/dir.mjs and opre/file.mjs).

Suspects, from the code: Tickets reloads every ticket on any change (one message and read per
file); Dir re-reads and hashes every file of a glob on a watch event; each key is a chain of
awaited cross-actor sends, each escaping, packing and checking its values; every paint builds
the whole screen.

Done when: the numbers are in this ticket, the hot spots are named, and each is filed as its
own fix.

## Findings (2026-12-02, a 2017 MacBook Pro, 658 tickets)

`node kanban/profile-bv.mjs <.kanban>` measures it again (opre's host takes a `trace`).

| | bv | board.mjs |
|-|-|-|
| `--print`, whole process | 2.3 s | 0.1 s |
| launch to first paint | 2.0 s | |
| a cursor key, to paint | 40–55 ms | |
| a drop, to paint / until quiet | 280 ms / 570 ms | |

- **Launch: compiling, 1.55 s of 2.3.** opre compiles every `.bv` on every launch (no build
  cache; `extract` runs twice per file). The rest: each of 658 tickets read twice (1380 file
  reads, 659 messages to Tickets' Dir) — `opre-caches-builds`, `bv-tickets-reads-each-ticket-once`.
- **A cursor key: local calls, not messages between actors.** A key sends 10 messages; its
  40 ms is inside `__main__`. Its private functions and lambdas compile to self-messages
  (`#selfSend` → `#dispatch`, a pending promise and a scan of ~100 handler arms with type
  checks), about 60% of a key's CPU; one per card in each `List.map` of a paint —
  `js-calls-a-local-function-directly`.
- **The paint does work per card per key.** `titleOf` is `List.index_of` over 658 slugs, for
  each card shown (about 13%); every card's height is computed again on each key —
  `bv-view-paints-from-an-index`.
- **A drop rereads every list, more than once.** 205 messages and 47 reads: Board's `arrange!`
  runs for each change a write raises and asks Lists for every column's cards each time —
  `bv-board-arranges-once-per-change`.

A key's cost is CPU only, so it scales with the machine: the user finds the board much quicker on a
2023 Mac mini. The ratio to board.mjs holds on both.

The file cells cost at launch and on a write; a key's cost is the js codegen's local calls and
the view's per-card work.
