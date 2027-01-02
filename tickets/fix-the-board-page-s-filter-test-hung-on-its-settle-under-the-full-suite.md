---
created: 2027-01-01
---
# Fix: the board page's filter test hung on its settle under the full suite

Problem: in one full `npm run test` of 2027-01-01 (readying `fix-an-own-function-s-integer-reply-as-a-list-function-s-arg-fails-to-build-on-rust`, a rust-only branch), dom `__tests__/browser/board_page.dom.test.js`, "the Brevity board — its cards › the filter keeps the cards that hold each word; the tabs on screen are marked", went past its 30 s timeout, and `afterEach`'s `releaseTestPages()` did too. The test waits on events, not on time: each step is `settle(p)`, which is `globalThis.__bv_quiet__()` in the page. So one of them never resolved. It passed in 13 other full runs that day, and twice alone after.

Expect: it passes in every full run. Find which settle hung and why the page never went quiet: a load that never finished, a quiet promise a pooled page's earlier test left behind, or a message that never came. Then fix that path.

## Seen again (2027-01-01)

Readying `fix-a-hole-in-an-over-lambda-gives-names-both-a-hole-and-a-function` (`npm run test`), the dom project: `board_page.dom.test.js` took 147 s, two cases over 30 s:
- "what its copy keeps › a commit: the ticket it pushes past the newest 30 kept short…" (the test, then its hook);
- "its copy of the branch › a page beside another takes the head it read, and reads nothing".

The file passed alone at once on that branch (15/15). The branch's front-end change can't reach the page: its three scripts (`site/board/copy.bv`, `tickets.bv`, `board.bv`) compile byte for byte the same on it as on `main`. So it's the page's waits under load, in cases other than the filter's.
