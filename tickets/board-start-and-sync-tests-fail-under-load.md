---
created: 2026-12-08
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
