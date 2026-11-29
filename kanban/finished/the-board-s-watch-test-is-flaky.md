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

## Done (2026-11-29)

- Not reproduced alone (0 in 12 runs of the file); seen only in full board runs, beside other
  suites' processes. Two causes fit, and both are dealt with:
  - **Slow under load:** the deadline is 5 s, still well under the 15 s poll the test guards
    against (`kanban/__tests__/watch.test.js`).
  - **A change lost at the watch's start** (FSEvents starts late on macOS, and `--watch` has no
    poll to catch up): `--watch` reads the board once more 250 ms after it starts, and prints
    only when the board changed (`kanban/board.mjs`), so the extra read prints nothing when
    nothing moved.
