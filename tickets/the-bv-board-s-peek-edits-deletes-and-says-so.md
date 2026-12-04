---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/e95f830c70e80b8836199c92636f6ad6a38a8ccd
---
# The bv board's peek should edit, delete and show its messages

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02).

Today, in the bv board's peek (`kanban/bv/__main__.bv:923-947, 475`):
- `e` and `d` do nothing (B:1245-1246).
- It has no message or y/n confirm line (B:707-708).
- Its footer lacks `e edit  d delete` and `fn-click to select` (B:709).
- A peeked ticket deleted on disk stays, showing "not found here"; B moves the peek to the next
  card or closes it, and clears a confirm (B:1088-1092).

Want: as B.
