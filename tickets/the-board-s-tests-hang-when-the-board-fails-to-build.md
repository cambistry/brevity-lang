---
created: 2026-12-26
---
# Fix: the board's tests should fail, not hang, when the board fails to build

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
