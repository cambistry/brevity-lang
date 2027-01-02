---
created: 2027-01-01
---
# Fix: the board page's filter test hung on its settle under the full suite

Problem: in one full `npm run test` of 2027-01-01 (readying `fix-an-own-function-s-integer-reply-as-a-list-function-s-arg-fails-to-build-on-rust`, a rust-only branch), dom `__tests__/browser/board_page.dom.test.js`, "the Brevity board — its cards › the filter keeps the cards that hold each word; the tabs on screen are marked", went past its 30 s timeout, and `afterEach`'s `releaseTestPages()` did too. The test waits on events, not on time: each step is `settle(p)`, which is `globalThis.__bv_quiet__()` in the page. So one of them never resolved. It passed in 13 other full runs that day, and twice alone after.

Expect: it passes in every full run. Find which settle hung and why the page never went quiet: a load that never finished, a quiet promise a pooled page's earlier test left behind, or a message that never came. Then fix that path.
