---
created: 2026-12-05
---
# Fix: the bv board's cursor leaves its ticket when a change lands, under load

`kanban/bv/__tests__/view.test.js`, "a change on disk keeps the cursor on its ticket": under
load (the full board suite beside a CPU hog per core) about a run in five ends with the
cursor on Iota, the card that came above Eta, not on Eta. It isn't a timeout: read through
the `test` key after the failure, `cursorCard` is `eta`, `wanted` is empty, no key is
handled, and the reJected column's row is 0, the row Eta had before the change. The cards
changed under the cursor with no refocus after.

Not found yet: which path. Taking `Board.changes` in one at a time didn't fix it, nor did
holding paints while one is taken in; recording each refresh into a cell hid it.

Fix: outside a key, a carry and a focus still waiting for its card, `paint!` puts the cursor
on its ticket wherever its column now has it. 15 of 15 full board runs pass under load.

Found on `the-bv-board-s-view-and-first-push-tests-fail-under-load` (landed by another
station as test waits; this one is the board's).
