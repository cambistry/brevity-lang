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

## Done

- **Markdown:** `Markdown` loads marked and DOMPurify by dynamic import at its first call (`src/codegen/browser/runtime.js`), but its two tests waited a fixed 100 ms. So a load that took longer under the full suite left `#shown` empty and the reply undrained. Both tests now wait on their event:
  - the browser test harness's `drainUntil(done)` drains until the reply has come;
  - its `waitFor(fn)` waits until `#shown` is set.
  - Each fails after 10 s.
- **The js constructor-block test:** nothing in its path waits on time, and it didn't recur here, so it's split off with what was found as `fix-a-constructor-block-s-failure-test-timed-out-under-the-full-js-project` (Exterminate).

### Probed

| | main | branch |
|---|---|---|
| dom project, all 8 cores busy, ×2 | 792 pass | — |
| Markdown file, all 8 cores busy, ×3 | 2 pass | — |
| dom project | — | 792 pass |
| the ten full `npm run test` runs of 2027-01-01 | all passed both files | — |

No run here failed `main`, so the branch's waits are proved only as not slower. The harness is used only by dom tests.
