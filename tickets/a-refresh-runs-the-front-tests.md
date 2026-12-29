---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/commit/22b94877cb50f9288096aa6e13e2b2bca71cf683
---
# Fix: a refresh never runs the front tests

Follow-up of `front-tests-are-named-front-test-js` (its self-review, 2026-12-26); on `main` before it.

Problem: `refreshTestsFor` (`kanban/branch.mjs`) never runs the `front` project. A branch in Review that
changes a `*.front.test.js`, or the front end the tests read (`src/`), is refreshed with the js
smoke test and the targets' runs, and a front test it breaks goes unseen until landing runs the full suite.
Its changed front tests are passed as a `--testPathPattern` to erlang, rust and browser, which skip them.

Expect: a refresh runs `npm run -s test:front` whenever it runs anything outside `kanban/` (it is quick: no
target is built). Changed `*.front.test.js` files leave the targets' `--testPathPattern`. A board test covers both.

## Done

`refreshTestsFor` (`kanban/branch.mjs`) puts `npm run -s test:front` ahead of the js smoke test whenever the
branch changes anything a test reads outside `kanban/`, and leaves a `*.front.test.js` out of the
`--testPathPattern` it passes erlang, rust and browser. The board tests in `kanban/__tests__/review.test.js`
cover both (a front test alone; with a shared test beside it); the existing cases now expect the front run.
`kanban/README.md` and `refresh.mjs`'s head say so (and name the browser project, which they had left out).

### Probed

Board only: no Brevity shape reaches it, so no compiler probe applies.

| Files changed | main | branch |
|---|---|---|
| `src/parser.js` | js | front, js |
| `__tests__/front/a.front.test.js` | js; erlang, rust, browser on that pattern | front, js |
| `a.front.test.js` + `__tests__/b.test.js` | targets on both | front, js; targets on `b` only |
| `kanban/claim.mjs` only | board | board |
| `notes/n.md` only | none | none |
