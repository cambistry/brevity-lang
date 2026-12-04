---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/32f9261bef832a21e6becaff73cbf5b9106c7c39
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

## Baseline under load (2026-12-02, 19:15, after `eae41e11`)

`node kanban/profile-bv.mjs [--load <n>]`: 20 cursor presses, 4 column moves, a grab, carry and
drop; `--load` runs n busy processes beside it, as a test run's workers are. 8 cores.

| key, to paint (ms) | load 0: median / p90 / slowest | load 8 | load 16 | CPU | bytes | messages |
|---|---|---|---|---|---|---|
| cursor | 32 / 37 / 43 | 32 / 39 / 87 | 34 / 41 / 154 | 40 | 10,992 | 10 |
| column | 46 / 49 / 49 | 45 / 48 / 48 | 50 / 54 / 54 | 61 | 11,000 | 10 |
| drop | 328 | 645 | 1,192 | 590 | 32,970 | 205 (47 reads) |

Under load a key's median holds; its tail and the drop grow. The drop's CPU doesn't change, so
the rest is waiting: each of its 205 messages and 47 reads yields, and each wait is longer on a
busy machine.

Where a key's CPU goes (load 0, 1.3 s over all the keys, the profiler's own left out):

- 35% messages: `#dispatch` 15%, `#selfSend` 12%, `receive` 2%: private calls as messages to
  the actor itself (`js-calls-a-local-function-directly`).
- 14% `(program)`: V8 outside JS (compiling, the event loop).
- 12% List operations: `_bv_list_index_of` 9% alone, the view's title, date and claim lookups
  by `List.index_of(slugs, slug)` (`__main__.bv`, `titleOf` and its kin), linear per card per
  paint.
- 18% the board's own code; 4% equality (`_bv_eq`); 4% Text escaping (`_bv_text_esc`,
  `_bv_text_unesc`); 4% GC; 3% packing and type checks; 1% opre's host.

Not measured: the terminal's own drawing. Each key writes the whole screen, 11 KB on the
profiler's 200×50 stand-in; Terminal.app ran at 24% CPU beside the board.
