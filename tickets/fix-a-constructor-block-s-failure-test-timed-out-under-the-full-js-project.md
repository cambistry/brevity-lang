---
created: 2027-01-01
---
# Fix: a constructor block's failure test timed out under the full js project

Problem: in two full runs on 2026-12-31 (`parse-errors-and-diagnostics-say-what-is-wrong`), js `__tests__/classes/constructor_block.test.js` failed on "a cell in a class's constructor block set from another actor's reply › fails the construction when the reply isn't its type", past jest's 5000 ms. Inside jest it takes 21–35 ms.

What `fix-a-constructor-block-failure-test-and-the-markdown-dom-tests-fail-under-the-full-suite` found:

- No wait on time in its path. `@make` builds `R`, whose construction sends `one` and waits. The failed `as` on the `'x'` reply fails the construction, and `make`'s catch routes its `ex`. The test sends the reply only after it sees the send.
- A timeout, rather than a failed assertion, fits a missing second post. `_nextPost` waits up to 2 s for each of the two posts, and js's `createActor` imports the compiled module (about 9,500 lines) afresh by a data URL each time.
- It didn't recur in ten full `npm run test` runs (2027-01-01), alone, with the failing run's seed, or in the file run with all eight cores busy.

Expect: it passes in every full run. Catch it when it fails (the posts it saw, and how long the import and each wait took), then fix the path that loses or delays the `ex`.
