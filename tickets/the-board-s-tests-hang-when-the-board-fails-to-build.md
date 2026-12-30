---
created: 2026-12-26
---
# Fix: the board's tests hang when the board fails to build, and leave a jest worker running

Met on `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`.

Problem: a compile error in `kanban/bv/__main__.bv` (an untyped `[]` reply) failed
`kanban/bv/__tests__/tickets.test.js` ("Test suite failed to run", from `wire/host.mjs`
`buildFile`), and then `npm run test:board` sat idle for over 20 minutes (its workers at 0% CPU),
holding the machine's test lock, until killed. A worker was left orphaned (parent 1) after the jest
process was killed.

Expect:
- A board build that fails ends the run red, with its error, in about the time a green run takes.
- No worker left behind.
- A test of it: a board whose source doesn't compile, its tests run, they fail and exit.

## From `a-board-test-leaves-its-jest-worker-running` (merged 2026-12-29)

_Fix: a board test leaves its jest worker running_

Problem: `npm run test:board` on `main` (2026-12-15, 295 tests, all passing) ends with "A worker
process has failed to exit gracefully and has been force exited", every run. Not the print test (it
ends cleanly alone, since `the-suite-compiles-the-bv-board-on-every-target` awaits its hosts'
close). Something else holds a handle past its file: a host not closed, a watcher, a timer.

Expect: the test found (`--detectOpenHandles`, or the files run one at a time), its teardown fixed,
and the suite ending clean.

## Merged from

- `a-board-test-leaves-its-jest-worker-running`

Each holds its own history. Title before the merge: _Fix: the board's tests should fail, not hang, when the board fails to build_.
