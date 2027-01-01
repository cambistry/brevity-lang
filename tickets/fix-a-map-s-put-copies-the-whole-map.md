---
title: "Fix: a `*Map`'s `put!` copies the whole Map, so building one is quadratic"
assigned: christohersmbp3
branch: t/fix-a-map-s-put-copies-the-whole-map
---
# Fix: a `*Map`'s `put!` copies the whole Map, so building one is quadratic

Problem: `m.put!(k, v)` on a `*Map` lowers to `m <- m.put(k, v)`, and the js runtime's `_bv_map_put` makes a new Map of every entry (`new Map(m)`), as `remove!` does. A loop of n `put!`s copies n²/2 entries. The web board keeps its copy of the branch's files in a `*Map` by sha (about 1,600), and a profile of a return visit has `_bv_map_put` first, at 2.2 s of 16 s.

```brevity
held *Map[Text, Boolean] = {}
over(items) (i Text) -> { held.put!(i, true) }
```

Expect: a write to a `*Map` no other value holds takes O(1), on every target. A Map read out into another value (bound, passed, returned, sent) keeps its entries when the cell is written after. The front end decides where a write may be made in place (notes/codegen-decides-nothing-2026-12-22.md), and `List.append` on a `*List` is the same question.
