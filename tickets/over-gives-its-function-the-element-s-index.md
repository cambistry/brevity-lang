---
created: 2026-12-03
---
# `over` gives its function the element's index

`over(xs) (x) -> {…}` gives each element but not its index, so code that walks two lists in step
writes a `repeat while` with a counter and reads each list with `List.at(ys, i)`. Each of those
reads is a `T?` (`notes/nullable-reads-2026-12-03.md`), so each needs an `as T`, though it can't
miss. The bv board has 45 `repeat while` loops, mostly of this kind (`List.at(claimOwn, i)` beside
`List.at(claimTags, i)` in `kanban/bv/__main__.bv`).

Proposal: a second param, the index: `over(xs) (x Text, i Integer) -> {…}`.

To decide:
- The spelling: a second positional param, or a named one (`i: Integer`).
- Whether `List.map`, `filter`, `find` and `reduce` take it too.
- Whether a read `List.at(ys, i)` with `i` from `over(xs)` stays `T?` (it does unless `ys` is
  `xs`: probably no special case).

Pairs with `a-range-of-integers-to-iterate` (counting with no list).
