---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/847c071ae850d6b3bd70e7bc79e4fee1281b7bf5
---
# Fix: a drop test fails intermittently in a full board run

Problem: in a full `npm run test:board`, a test in `kanban/__tests__/drop.test.js` fails now and
then, a different case each time ("while its write waits, through a reload from disk", "a
carried card stays where it is carried › when the lists change on disk"). Each time the file
alone passed on every rerun. Seen three times on 2026-12-01; not caused by that day's changes,
which didn't touch the file.

Expected: the drop tests pass every time. Likely a wait in the test (a reload or a file watch)
that a loaded machine misses; find which, and wait on the event, not on time.
