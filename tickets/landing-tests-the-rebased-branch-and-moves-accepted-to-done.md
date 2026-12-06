---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/75d2f85977e0da9ad5f97275e11d4ba94ebbfd22
---
# Landing tests the rebased branch, and Accepted moves to Done

The user (2026-12-05), refining `review-on-branch-land-on-accept`:

- The automatic workflow moves tickets from Accepted to Done, and should. An Accepted ticket
  already on `main` (landed before review stayed on the branch: a `commit:` in its front matter,
  no `t/<slug>` on origin) has nothing to land: it goes to Done.
- The landing sequence: rebase onto `main` locally, run the full suite locally; once green,
  squash-merge onto `main` (and push). On conflicts, resolve them and repeat the cycle until it
  succeeds.

So `land.mjs` tests the rebased branch before the squash (not the merge after it), and a push
refused because `main` moved goes round again: rebase, test, squash. `claim.mjs accepted` moves
the landed Accepted tickets to Done and lists the rest to land.

## Decision (2026-12-05, the user)

The full suite can be skipped when only a component like the board was edited: only the
component's tests need to run. `kanban/branch.mjs` `testsFor`: a branch whose changes on main are
all in `kanban/` (beside what no test reads) runs `npm run test:board` alone; one changing nothing
a test reads runs nothing. `opre/` is no component: the compiler's tests read it.
