---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/f4a91cd6ccbeb2ad5db28d4a502199e4e1d9c5c5
---
# Fix: the bv board writes and syncs its lists differently from board.mjs

From a comparison of `kanban/board.mjs` (B) with `kanban/bv` (2026-12-02).

Problem:
- **A card is briefly in no list.** `Lists.place!` (`kanban/bv/model/lists.bv:83-95`) drops the
  card from the other lists, then writes the one it joins. B writes the list it joins first, each
  atomically by a rename (B:346-368): a reader may see it twice, never nowhere.
- **The first push never happens.** `push!` counts `origin/kanban..HEAD`
  (`kanban/bv/model/sync.bv:61-66`); with no `origin/kanban` that fails, and nothing is pushed.
  B pushes to create it (B:1061).
- **Sync order.** B fetches and rebases, re-reads the lists, applies its pending changes, writes,
  commits, pushes (B:1045-1067). The port writes at once, then commits, rebases, pushes.
- **Errors.** B reports any git failure as `sync: …`; the port reports a rebase conflict or a
  failed push, and a failed commit is silent.
- **The poll and `r` push.** B's poll only fetches and rebases, and `r` only re-reads the disk.
  The port's poll (`__main__.bv:1098-1100`) and `r` (`:982-986`) run a full sync: commit, rebase,
  push. B polls once at startup; the port's first poll is 15 s in.
- **Quit doesn't wait.** B leaves the screen, says `syncing order…`, waits for its git queue and
  prints any `sync:` error (B:1143-1154). The port's `leave!` exits at once (`:541-544`), which
  can cut a sync off (inferred).

Expected: as B, in each of these.
