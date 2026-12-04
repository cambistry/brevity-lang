---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/e11473ff6343d8c053d1761ea48e33729f7abd29
---
# The bv board should ask why a card is rejected

From `b34844fa` in `kanban/board.mjs` (B), after the bv tickets were written.

Today: the bv board's `drop!` (`kanban/bv/__main__.bv:585-597`) moves a card from Review into
reJected and asks nothing. It reads a `## Rejected` section and prints `!rejected` (`view/print.bv`).

Want, as B (B:467-486, 881-884): dropping a card from Review into reJected prompts
`Rejected because:`; Enter appends a dated `## Rejected` section with the reason to the ticket,
and the board says `rejected <slug>: reason added`. See `notes/rejection-comments-2026-12-02.md`.
