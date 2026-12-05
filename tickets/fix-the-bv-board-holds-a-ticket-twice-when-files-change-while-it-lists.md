---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/61513f129235e4b50b745bb24464681dd9113ae8
---
# Fix: the bv board holds a ticket twice when files change while it reads the listing

The board suite's intermittent failure (seen through 2026-12-03 and 12-04, landings stopping
on it and passing on a rerun). It is `kanban/bv/__tests__/tickets.test.js`, about one run in
three or four on `main` (4a6a8d4e), alone or in the suite:

- "stays current through files added and deleted while it reads: every ticket held, none twice,
  none missing": `all` holds churned tickets twice (`churn-01`, `churn-02`, … in the list once
  more each).
- "a ticket made here is held as a ticket from the moment its file changes, before the listing
  is read again": two extra tickets held (`churn-56`, `churn-59`).

`relist!` (`kanban/bv/model/tickets.bv`) builds `all` from a listing while `sub tickets`
changes to single files land between its awaits, each adding to or filtering `all`; `relist!`
then writes `all <- out`, which can repeat a ticket a change added meanwhile, or drop one. Find
the interleaving, make a listing and the file changes compose (one owner of `all`, or a change
that arrives during a relist applied over its result), and make the test pass every time.
