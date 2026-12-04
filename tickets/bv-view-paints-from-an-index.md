---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/96f9aac578ad947d417f80de5b5a80c28f34492d
---
# The bv board's paint should look a card up, not search for it

From `profile-the-bv-board`: `titleOf` in `kanban/bv/__main__.bv` is `List.index_of` over every slug (658) for each card shown, on each key (about 13% of its CPU), and each card's height is computed again on every key. Keep the titles by slug, and the heights, from the last refresh. Measure with `node kanban/profile-bv.mjs`.
