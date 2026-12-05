---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/1b843c70b6ee8316819e1463ed4684393fdece10
---
# Fix: the bv board's move after a first push sometimes never reaches origin

`kanban/bv/__tests__/sync.test.js`, "a first push makes origin's branch": origin's branch is
deleted, a card is moved, and the test waits for origin to hold the move. Under load (the
full board suite beside a CPU hog per core), about 2 runs in 45 never see it: origin keeps
the lists from before the move (`['alpha\nbeta', 'gamma']`) for over 20 s, and the test times
out. Unloaded, and the sync file alone under load, it never failed.

The first push makes the branch with the pre-move commit; the move's commit then needs a
second push. Likely a sync started while the first was running that is dropped, or a
"pushed" state set from the first push's result: worth reading `kanban/bv/model/sync.bv`
for a run that can overlap another, as `Board.arrange!` guards with its run counter.

Found on `the-bv-board-s-view-and-first-push-tests-fail-under-load`, which gave the test's
wait 20 s (it had 5 s, under jest's 5 s timeout).
