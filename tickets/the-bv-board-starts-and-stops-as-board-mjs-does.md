---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/13bcc08f0b3267690d524cabaaca70358e6722cf
---
# The bv board should start, fail and stop as board.mjs does

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02).

Today the bv board lacks:
- `--watch` (B:1113-1130, 1328).
- Startup checks: no `.kanban` worktree prints the setup hint and exits 1 (B:1332-1335); stdin not
  a terminal prints `board: needs a terminal…` (B:1336-1339). `Sync.sync` skips silently outside a
  work tree (`kanban/bv/model/sync.bv:78-81`).
- A failed read: B shows `board: not reloaded: …` and keeps the board (B:1069-1079), and
  `--print` exits 1 (B:1326).
- A watch on `kanban/columns` (B:1109): the bv board arranges again only on list or ticket
  changes (`model/board.bv:80-81`, inferred).
- B's tab title, `Kanban — <repo>` (B:916; the bv board's is `Kanban`), and a copy failure's text
  (B shows the error; the bv board `pbcopy exited -1`).
- A claim's handle keeping its station colour under the cursor or carried (B:850-865; the bv
  board replaces it, `__main__.bv:298`).

Want: as B.
