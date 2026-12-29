---
created: 2026-12-26
---
# Fix: a refresh never runs the front tests

Follow-up of `front-tests-are-named-front-test-js` (its self-review, 2026-12-26); on `main` before it.

Problem: `refreshTestsFor` (`kanban/branch.mjs`) never runs the `front` project. A branch in Review that
changes a `*.front.test.js`, or the front end the tests read (`src/`), is refreshed with the js
smoke test and the targets' runs, and a front test it breaks goes unseen until landing runs the full suite.
Its changed front tests are passed as a `--testPathPattern` to erlang, rust and browser, which skip them.

Expect: a refresh runs `npm run -s test:front` whenever it runs anything outside `kanban/` (it is quick: no
target is built). Changed `*.front.test.js` files leave the targets' `--testPathPattern`. A board test covers both.
