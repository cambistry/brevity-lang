---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/27272107a77357f1370e9d34dbbe916b7d83b059
---
# The bv board should arrange its columns once per change, from the lists that changed

From `profile-the-bv-board`: a drop costs 205 messages and 47 file reads, 280 ms to paint: Board's `arrange!` (`kanban/bv/model/board.bv`) runs for each change a write raises and asks Lists for every column's cards each time (26 `cards` per drop). Arrange once per change, asking only for the lists that changed. Measure with `node kanban/profile-bv.mjs`.

## Seen 2026-12-02: arranges interleave

`model/board.bv`'s `arrange!` awaits Lists and Tickets, and a `Tickets.changes` arrange and a
`place!` arrange run interleaved: the view's `make!` read columns without its new card, and a
view's `Board.changes` came four times for one `n`. The view copes (`wanted`, `inKey` in
`__main__.bv`, from `the-bv-board-keeps-its-cursor-on-its-ticket`), but one arrange at a time,
the latest winning, would make a read after a write see it.
