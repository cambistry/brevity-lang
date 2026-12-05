---
created: 2026-12-04
---
# A read on a class instance, made answering a `$sub`, goes out as a `$sub`

Blocks `the-bv-board-s-columns-watch-only-the-tickets-they-show`: the board's tickets model
holds a Column per list, and its `@rows(status)` reads that Column's rows.

```brevity
Column = *(start List[Text]) -> {
  @cards *List[Text] = start
  @rows = { … tickets["#{slug}.md"].title … }
  @fill! = (cards List[Text]) -> { @cards <- cards }
}
todo = Column([])
@rows = (status Text) -> {
  r List[Text] = todo.rows()
  return r
}
```

A subscriber to `@rows` gets the first value, then nothing: a `fill!`, or an edit of a ticket
in the window, publishes nothing. `todo.rows()` goes out plain. `reactive-reads-2026-12-04.md`
makes every read made answering a `$sub` a `$sub`; the landed work follows reads through an
address, a singleton class's function (`:Q:sum`) included, and sends a read on an actor held as
a value (`#<:…>`, js `#_read`) plain. The same holds for an instance kept in a List.

Want: a read on a class instance, held by name, as a value, or in a List, answering a `$sub`, is
a `$sub` to it, kept and ended as any other; on js, erlang and rust.
