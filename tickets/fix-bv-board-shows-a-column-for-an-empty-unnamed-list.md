---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/6046bc9e8426fa4f65bfc3bc0ee571ce99b20dd2
---
# Fix: the bv board shows a column for an empty list the columns file doesn't name

`opre run kanban/bv --print` ends with `## ?future (future, 0)`, which `npm run board -- --print`
doesn't: .kanban holds an empty `lists/future`, and the columns file no longer names `future`.
`kanban/board.mjs` makes a column for an unnamed status only from the tickets that have it
(`unknownColumns`); `kanban/bv/model/board.bv`'s `arrange!` makes one for every list file
(`Lists.statuses`).

Done when: an unnamed list with no cards makes no column, as in board.mjs (a board test), and
the bv print matches board.mjs's over the real .kanban.
