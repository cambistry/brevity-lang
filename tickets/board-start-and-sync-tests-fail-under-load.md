---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/board-start-and-sync-tests-fail-under-load
---
# Board tests "the board starting" and "the board's sync" fail intermittently

Under `npm run test && npm run test:board` (the board's tests right after the full suite), and
once in a plain `npm run test:board`, intermittently:

- `kanban/bv/__tests__/start.test.js`, "titles its tab with the checkout it is of": the title
  read back is `""` (expected `Kanban — board-start-…`).
- "the board's sync › a slug gone beyond kanban, which a rename can't follow: a t/<slug> branch,
  here or on origin, or a line of main's kanban/landed".

Each passes alone, three runs of three, on `main` and on a ticket's worktree (2026-12-08, readying
`rename-type-to-value`). Want: what the test reads before the board has written it (a wait on
the title, the sync's git state), and a wait on that, not a longer timeout.

## Done

- The sync case: it made `refs/remotes/origin/t/zeta` by hand, and a poll still running beside it
  (its `current!` fetches `+refs/heads/t/*` with `--prune`, which succeeds once origin holds `main`,
  as it does from the case before) dropped it: `escaped!("zeta")` replied `""`. Zeta's branch is
  pushed to origin and fetched, as a real one is, so a fetch keeps it. Checked with a poll set off
  during the case: it failed before the fix, at `escaped('zeta')`, and passes after.
- The start case: its title read `""` because its 25 s wait (already a wait on the title) ran out
  while each case built the app under load. `fix-the-board-s-start-test-times-out-under-load`
  (in Review) builds the app once for the file; each case takes about 0.1 s.
