---
created: 2026-11-29
---
# The board's watch test is flaky

Seen 2026-11-29: `kanban/__tests__/watch.test.js`, "the board shows changes on disk as they
happen › a ticket retitled", failed once in about six runs of `npm run test:board`, with no
change to `kanban/board.mjs`; reruns pass. Probably the file watcher's timing against the
test's wait.

Want: the test waits on what the board shows (as `__tests__/opre/files/` waits with a bounded
`until`), not on a fixed time, so it passes every run.
