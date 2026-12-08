---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-name-bound-again-as-a-cell-is-read-as-the-later-cell
---
# A name bound again as a cell is read as the later cell

Landed with `a-body-cell-read-before-its-line-compiles` (4b9705d1): the board no longer compiles.
`kanban/bv/__main__.bv`'s `splitPane` binds `i` as a local, reads it, and further down declares a
cell `i *Integer = 0`:

```brevity
i = List.index_of(claimSlugs, slug)
claimed List[Text] = if (i < 0) [] else [...]
...
i *Integer = 0
```

The body-order check (src/init_order.js, checkBodyOrder) takes the read in `claimed` for the cell
below: `'i' is read before its declaration (by 'claimed')`. The read is of the local bound above
it. Every board test fails to load (`npm run test:board`).

Want: a read of a name bound above it, in the block, is of that binding; the board compiles again.
