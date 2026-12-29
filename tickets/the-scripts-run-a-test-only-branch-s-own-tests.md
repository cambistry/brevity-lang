---
created: 2026-12-06
---
# The scripts should run a test-only branch's own tests

The rule, memory/testing.md (2026-12-06): a branch changing nothing but test files and their
fixtures (and what no test reads) runs only its tests, each on every project that runs it: a shared
`__tests__/` file on js, erlang and rust; `__tests__/opre/` under opre; the board's under board.

Today: the scripts don't choose it; it's passed by hand as `--test`.

Expect: `testsFor` / `refreshTestsFor` (kanban/branch.mjs) give that command for such a branch, so
review.mjs, refresh.mjs and land.mjs choose it themselves; tests of the choice beside
"the tests a branch needs" (kanban/__tests__/review.test.js). A fixture is a file under a test's
directory that isn't a `.test.js`.
