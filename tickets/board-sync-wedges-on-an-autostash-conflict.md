---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/board-sync-wedges-on-an-autostash-conflict
---
# Board sync wedges on an autostash conflict, and says nothing

Seen 2026-12-07 on this station: `.kanban` stopped pulling, 10 commits behind origin, while the board was used normally.

`kanban/bv/model/sync.bv:61` (and `kanban/board.mjs:1028`) integrate with `git rebase -q --autostash origin/kanban`. When the board holds an unpushed edit (here: a new ticket's line at the top of `lists/todo`) and origin changed the same lines (`consolidate-test-fixtures-…` added at the top), the rebase succeeds but the stash's re-apply conflicts. Git leaves the file unmerged (`UU`, conflict markers in the list) and the stash kept. Every later pull and rebase refuses on the unmerged path, so the station stops syncing, and the board's own moves (an Accept, the new ticket) never reach origin. `claim.mjs` fails too ("pull failed"). Nothing on the board said so.

Two old autostash entries are still on the shared stash stack from earlier occurrences (`stash@{0}`, 2026-12-07 09:39, `lists/todo`; `stash@{1}`, 2026-12-03, `lists/done` → `lists/someday`).

## Wanted
- The board never leaves `.kanban` mid-conflict: commit its own edits before integrating (as a move does), so there's nothing to autostash; or detect a failed re-apply and settle it (a list conflict is a line merge: keep both lines).
- A sync that fails shows on the board, not only in a log.
