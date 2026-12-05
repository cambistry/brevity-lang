---
created: 2026-12-05
---
# Fix: the bv board's cursor leaves its ticket when a change lands, under load

`kanban/bv/__tests__/view.test.js`, "a change on disk keeps the cursor on its ticket": under
load (the full board suite beside a CPU hog per core) about a run in five ends with the
cursor on Iota, the card that came above Eta, not on Eta. It isn't a timeout: read through
the `test` key after the failure, `cursorCard` is `eta`, `wanted` is empty, no key is
handled, and the reJected column's row is 0, the row Eta had before the change. The cards
changed under the cursor with no refocus after.

Not found yet: which path. Taking `Board.changes` in one at a time didn't fix it, nor did
holding paints while one is taken in; recording each refresh into a cell hid it.

Fix: outside a key, a carry and a focus still waiting for its card, `paint!` puts the cursor
on its ticket wherever its column now has it. 15 of 15 full board runs pass under load.

Found on `the-bv-board-s-view-and-first-push-tests-fail-under-load` (landed by another
station as test waits; this one is the board's).

## Blocked

Decision (2026-12-05, the user): it stays here, parked with this comment. Neither landed nor
dropped: if the failure (`cursorCard` right, the cursor's row stale) shows again, land the fix
on its branch; until then it waits.

**It showed again (2026-12-05):** in a load run of the board suite (a CPU hog per core), run 2:
"a change on disk keeps the cursor on its ticket" saw the cursor on Iota's row (1) with Eta
moved to row 2. So, per the decision, the fix lands.

The question was: land the fix, or drop it?

On main with af753073 (the board's tests wait by the clock; another station's landing of
`the-bv-board-s-view-and-first-push-tests-fail-under-load`), the view test passes 18 of 18
full board runs under load, where it failed about one in five before. So the failure no
longer shows, and the `paint!` change isn't shown to be needed. The state read at the old
failures (`cursorCard` right, row stale) still says the board can leave the cursor's row
on an older board, unseen now.

Leaning: drop it (Won't Do) unless the failure comes back; a change to the live board
should answer a failure that can be seen.

Done: the fix, on `t/the-bv-board-s-cursor-leaves-its-ticket-when-a-change-lands-under-load`
(`WIP:` commit, `kanban/bv/__main__.bv` only; the board suite green). Next, if it's
wanted: `land.mjs` with `--test "npm run test:board"`.

## Blocked (2026-12-05, again): land or drop?

The failure that showed again had another cause, now fixed: the host (opre/file.mjs) didn't tell
a Dir of a write through it that put back text the file held before an outside change, so the
board's model kept an older list (`the-bv-board-s-lists-model-keeps-an-older-list-when-two-changes-to-it-overlap`,
landed 46846574). With that fix and without this one, 40 runs of the board suite under load
(a CPU hog per core) passed, this ticket's view test with them; before it, about 3 in 40 failed.

The question: land the `paint!` fix anyway (the cursor kept on its ticket at every paint, a guard
against any model lag), or drop it (Won't Do)? Leaning: drop; no failure it answers is seen now.

Done: the fix on `t/the-bv-board-s-cursor-leaves-its-ticket-when-a-change-lands-under-load`, rebased onto 1b843c70; the board suite green. Next, if wanted: rebase
on main and land with `npm run test:board`.
