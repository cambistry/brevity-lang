---
created: 2026-12-31
branch: t/fix-a-constructor-block-failure-test-and-the-markdown-dom-tests-fail-under-the-full-suite
---
# Fix: a constructor block's failure test and the Markdown dom tests fail now and then under the full suite

Problem: in two full-suite runs of `npm run test` (landing `parse-errors-and-diagnostics-say-what-is-wrong`, 2026-12-31), the same three tests failed, and a third run passed them all:

- js `__tests__/classes/constructor_block.test.js`, "a cell in a class's constructor block set from another actor's reply › fails the construction when the reply isn't its type": exceeded jest's 5000 ms timeout (45 ms alone).
- dom `__tests__/browser/markdown.dom.test.js`, both tests: `#shown`'s innerHTML was `""`, and "replies a text's HTML" got no reply.

Each passes alone, with the failing run's seed (`--randomize --seed=-1996153539`), in the js and dom projects run together (5925 tests), and in the two files run on all six projects. `main` at f80567f21 passed one full run. So it shows only under the full suite's load, and it's not known whether the branch made it likelier.

Expect: both pass in every full run. Find what waits: the js test's failed `as` reply arriving late or not at all, the page's vendored marked/DOMPurify loading or settling late. Then make the test wait on the event, not on time, or fix the path that drops it.
