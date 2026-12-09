---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/commit/db8d233bab248fd1e0dccd8015f37c37bae15a90
---
# mouseover ticket highlight

A subtle cursor tracker behavior - maybe grey foreground/text color

## Decisions

- The card under the pointer shows in grey text (`ESC[90m`), while the board is browsed. The
  cursor's card and a carried one keep their own styles.
- The terminal reports motion with no button held (`?1003h`), told as a `move`; of moves read at
  once, only the last is told. The board paints on a move only when the card under the pointer
  changes.
- A key clears the highlight until the pointer moves again: the terminal doesn't say when the
  pointer leaves its window, and a card left grey there would stay so through keyboard work.
- The card is found from the pointer's cell at each paint, so it stays right when the wheel
  scrolls the column or the board changes under the pointer.

## Done

- `kanban/bv/system/terminal.mjs`: `?1003h` on entering and off on leaving; a `move` report.
- `kanban/bv/__main__.bv`: the pointer's cell, and the grey style in `bodyOf`.
- Tests: `terminal.test.js` (a move, and a run of them), `view.test.js` (the grey card, the
  cursor's card unchanged, no paint for a move on the same card, a key clearing it).
- `kanban/board.mjs`, the fallback board, is unchanged.
