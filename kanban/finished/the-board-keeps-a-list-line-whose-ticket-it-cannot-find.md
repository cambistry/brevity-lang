---
created: 2026-11-29
---
# Fix: the board drops a list line whose ticket file it can't find

From the user, 2026-11-29: 24 cards vanished from Review on one workstation.

Problem: `loadLists` in `kanban/board.mjs` keeps only the lines of `.kanban/lists/<status>` whose
ticket the checkout holds (`.filter(s => tickets.has(s))`). A ticket landed on another
workstation's unpushed `main` (its file in `kanban/finished/`, its line pushed on `kanban`) has no
file here, so its card silently isn't shown. Worse, the next write of the lists (a move, a drop)
writes them without those lines and pushes that: the lines are lost on `origin/kanban`.

Expected:

- A line whose ticket isn't in this checkout is kept, in place, on every write.
- The board shows it, marked as not found here (its slug, with why), rather than hiding it.
- `--print` lists it the same way.
