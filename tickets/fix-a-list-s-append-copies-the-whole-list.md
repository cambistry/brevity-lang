---
title: "Fix: a `*List`'s `append!` copies the whole List, so building one is quadratic"
branch: t/fix-a-list-s-append-copies-the-whole-list
---
# Fix: a `*List`'s `append!` copies the whole List, so building one is quadratic

Problem: `xs.append!(v)` on a `*List` lowers to `xs <- List.append(xs, v)`, and the js runtime's `_bv_list_append` walks the List into an array, pushes one value and builds every cell again (`_List.from`). A loop of n appends copies n²/2 cells. The web board builds `lists` in `site/board/copy.bv` so (`lists <- List.append(lists, l)`). Its List is short, but a long one is quadratic as a `*Map`'s writes were.

Expect: an append to a `*List` no other value holds takes O(1), on every target, as `fix-a-map-s-put-copies-the-whole-map` made a `*Map`'s writes. A List read out into another value (bound, passed, returned, sent) keeps its values when the cell is written after. The front end marks the cell's writes in place as it marks a Map's (src/in_place_writes.js). A js List is cells that share their tails (`1 >> xs` shares `xs`), so an append in place needs a List that another List's cells can't reach, or a representation of its own.
