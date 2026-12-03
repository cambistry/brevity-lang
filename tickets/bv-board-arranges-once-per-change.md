---
created: 2026-12-02
---
# The bv board should arrange its columns once per change, from the lists that changed

From `profile-the-bv-board`: a drop costs 205 messages and 47 file reads, 280 ms to paint: Board's `arrange!` (`kanban/bv/model/board.bv`) runs for each change a write raises and asks Lists for every column's cards each time (26 `cards` per drop). Arrange once per change, asking only for the lists that changed. Measure with `node kanban/profile-bv.mjs`.
