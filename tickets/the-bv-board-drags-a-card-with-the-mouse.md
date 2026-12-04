---
created: 2026-12-03
---
# The bv board should drag a card with the mouse

After `the-bv-board-selects-a-card-on-a-click`, which adds the Terminal's mouse subscription.

Today: a card is carried with space and the arrows, and dropped with space or Enter.

Want: press on a card and move the pointer to carry it; release to drop it where it is.
- **Terminal (`kanban/bv/system/terminal.mjs`):** button-event tracking (`?1002h`, and `?1002l`
  where the screen is given back), so motion with a button held is reported: a `drag` kind in
  the mouse subscription.
- **View:** a press that moves to another cell grabs the card; a press and release in one place
  stays a click. Motion carries the card to the column and row under the pointer, through the
  carry the keys use, so the drop's commit, Review → reJected's prompt and a drop into Active's
  claim are unchanged. Release drops it; Esc during a drag cancels it, as for a carry.
- Past the left or right edge, the hidden columns scroll into view, as a carry by arrows does.
- Motion is reported for every cell crossed: a paint per report must keep up, or reports
  between paints coalesce to the latest (see `bv-view-paints-from-an-index`).

## Blocked

Waits on `the-bv-board-selects-a-card-on-a-click` (in To Do when this was claimed), which adds the
Terminal's mouse subscription this builds on. Nothing done yet; no branch. Next: once it lands,
start here from `main`.
