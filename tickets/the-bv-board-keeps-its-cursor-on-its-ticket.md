---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/99ea136dffef6a5f3b87abffac8c5b461f34c529
---
# The bv board should keep its cursor on its ticket when the lists change

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02).

Today:
- On a change on disk, `refresh!()` (`kanban/bv/__main__.bv:1065-1081`) keeps the cursor's row
  index, which can land on another ticket. B keeps it on its ticket (`keepView`, `focusSlug`,
  B:256-275).
- While carrying, the bv board ignores `Board.changes` until the drop (`:1134-1139`). B applies
  them and places the carried card again by its neighbours.
- A drop places the card by index (`:588-592`). B places it by its neighbours: after the card
  above it, else before the one below (`placeNear`, B:324-332), so a change meanwhile doesn't
  shift it.

Want: as B.
