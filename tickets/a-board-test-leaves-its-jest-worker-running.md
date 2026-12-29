---
created: 2026-12-15
---
# Fix: a board test leaves its jest worker running

Problem: `npm run test:board` on `main` (2026-12-15, 295 tests, all passing) ends with "A worker
process has failed to exit gracefully and has been force exited", every run. Not the print test (it
ends cleanly alone, since `the-suite-compiles-the-bv-board-on-every-target` awaits its hosts'
close). Something else holds a handle past its file: a host not closed, a watcher, a timer.

Expect: the test found (`--detectOpenHandles`, or the files run one at a time), its teardown fixed,
and the suite ending clean.
