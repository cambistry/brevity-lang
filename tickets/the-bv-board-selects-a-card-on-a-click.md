---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/395e4a63df4685bf320d685353a53d286a840941
---
# The bv board should select a card on a click

Today: the Terminal actor (`kanban/bv/system/terminal.mjs`) turns on SGR mouse reporting
(`?1000h ?1006h`) so a wheel scroll doesn't arrive as arrow keys, and `keysOf` drops every mouse
report. A click on the board does nothing.

Want:
- **Terminal:** a subscription for the mouse beside `key`, e.g.
  `sub Terminal.mouse, (kind: Text, x: Integer, y: Integer)`, with `kind` one of `press`,
  `release`, `wheel-up`, `wheel-down` (and the button, if a right click is to differ). `keysOf`
  splits mouse reports from keys rather than dropping them; `key` is unchanged. Typed in its
  `document`, its Text escaped on the wire as the others are.
- **View (`kanban/bv/__main__.bv`):** a press on a card puts the cursor on it. `x` gives the
  column from the layout (the first visible column, the column width and the gap), and `y` the
  card from `rowAtLine(heights, top, y)` with that column's `scrollTop`, as a carried card's row
  is found today.
  - A press on no card (a gap, the header, the split pane, the status line) does nothing.
  - A double click (two presses on one card within ~400 ms) opens the peek, as Enter does.
  - The wheel scrolls the column under the pointer.
  - In the peek, a filter, a carry or a prompt (`m`, `j`, Rejected because), a press does
    nothing.

Tests: `kanban/bv/__tests__/terminal.test.js` for the reports (press, release, wheel, a report
split across two `data` chunks, keys and reports mixed in one), `view.test.js` for the view,
driven as keys are.

Followed by `the-bv-board-drags-a-card-with-the-mouse`.
