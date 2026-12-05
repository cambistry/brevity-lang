---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/cca143e060a5cccace7280d688a58da2af6433a4
---
# Board: up/down arrows should scroll within the ticket view

Line scrolling. Left/right synonyms for page up/down.

Open up vi keys g,h,j,k for ticket navigation.

## Done (2026-12-05)

In the ticket view: up and down scroll a line; left and right page, as PgUp/PgDn do. The vi keys
walk the tickets, as the arrows did: `j` `k` down and up, `h` `l` across columns. "g,h,j,k" is
read as `h j k l`: `g` already opens the landed commit in the view, and stays that. The board's
own keys are unchanged (`j` jumps to a column there).
