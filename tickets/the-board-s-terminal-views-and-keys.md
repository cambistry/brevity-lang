---
created: 2026-12-01
---
# The board's terminal views and keys

The real board's terminal UI, under `kanban/bv/`, on its model
(`the-board-model-places-cards-in-columns`) and the terminal actor (`kanban/bv/terminal.mjs`): the
board view (a window of columns, a cursor, grab and drop), the ticket view, the keys
(`BOARD_KEYS` in `kanban/speculative/board.bv`), and painting on resize and on each change the
watches report. Design reference: `kanban/speculative/board.bv` (`BoardView`, `TicketView`).

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.
