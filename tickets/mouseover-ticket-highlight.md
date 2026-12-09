---
created: 2026-12-08
---
# mouseover ticket highlight

A subtle cursor tracker behavior - maybe grey foreground/text color

## Decisions

- The card under the pointer shows in grey text (`ESC[90m`), while the board is browsed. The
  cursor's card and a carried one keep their own styles.
- The terminal reports motion with no button held (`?1003h`), told as a `move`; of moves read at
  once, only the last is told. The board paints on a move only when the card under the pointer
  changes.
- A key clears the highlight until the pointer moves again: the board may have scrolled under it.
