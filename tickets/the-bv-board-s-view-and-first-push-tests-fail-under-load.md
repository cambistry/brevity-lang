---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/af753073b354d0fb37022d596fc606c924ef58cc
---
# Fix: the bv board's view and first-push tests fail under load

Run after the full suite (`land.mjs --test "npm run test && npm run test:board"`), these fail
now and then, and pass when run again or alone (view 3/3, sync 6/6 alone):

- `the board's view › a change on disk keeps the cursor on its ticket, and a carried card
  where it is carried; a drop goes by its neighbours`
- `the board's view › a claimed card under the cursor keeps its handle in its station's colour`
- `the board's sync › a first push makes origin's branch`, after
  `fix-the-bv-board-s-first-push-test-sees-lists-in-another-order`: its failures then were
  jest's 5 s test timeout, and it now waits twice (`until`, up to 5 s each).

Likely the waits against jest's default 5 s timeout on a loaded machine. Found landing
`a-dot-read-of-a-type-s-function-on-any-expression-is-refused-as-on-a-name`.
