---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-board-s-tests-hang-when-the-board-fails-to-build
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

## Done

- **A board that doesn't build fails its print run.** `kanban/bv/__tests__/print.test.js`'s `run`
  rejects with the host's error when `start` does (its build failed); it waited on `exit`, which
  never came, so each target's test sat out its 900 s bound. A test of it: the board copied with
  `@brokenForTest = { return [] }` in its `__main__.bv`, its print run on js, erlang and rust, each
  failing with "__main__.bv: An empty '[]' replied with no declared reply has no element type", in
  about 3 s.
- **No worker left behind.** The board's `/system/clock` set a real `setInterval` for each
  `Clock.every` (the board's 15 s poll), and nothing cleared it: `host.close` ended rust's
  processes, erlang's VMs and the file watches, never an `.mjs` actor. The host keeps each `.mjs`
  actor with a `close()` and calls it as it closes (wire/host.mjs); the clock's clears its intervals
  (kanban/bv/system/clock.mjs). wire/README.md says so. A test of it: `clock.test.js`, the host
  closed, every interval cleared.
- The green run that didn't exit for 9 hours (2026-12-30) was a rust print hung in
  `print.test.js` under load: `plover-callback-on-rust-times-out-under-the-full-run`'s race, fixed
  there.

### Probed

| Check | Before | After |
|---|---|---|
| `npm run test:board`, `__main__.bv` with `@brokenForTest = { return [] }` appended | idle over 6 min, 7 workers at 0% CPU, killed | red in ~75 s, the compile error shown |
| each board test file run alone (26) | `children`, `claims`, `inbox`, `start`, `view` (bv): "A worker process has failed to exit gracefully" | `children` and `clock` together: none |
| `npm run test:board` | the worker message every run | 348 passed in 78 s, no worker message |
