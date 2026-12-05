---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/fb5df5cc04642eb0746288a43bb8fba2207e8f26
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

## Work (2026-12-04)

- js: `#_childRead` answers a held instance's read with a `$sub` to it (`to: ':<op>'`,
  `from: '__parent'`), kept and ended with the subscription's other reads; `$unsub` goes to
  the instance. A function with an early `return` is a method (`#op_xFn`) outside the dispatch
  chain: it takes `_bv_ans`, and its reads are rewritten as the chain's are (`answeringReads`).
- erlang: `bv_child_call_` / `bv_child_sub_`: a `$sub` through `bv_dispatch_msg`; its deps
  are `{child, Pid, Op}`, ended by an `$unsub` to the Pid whose reply lands as a launched call's.
- rust: `child_<class>_dispatch_at` subscribes from `__dep` while `bv_ans` is set;
  `bv_publish` to `__dep` holds the value and defers `bv_republish`; `bv_end_deps` ends it
  through `child_dispatch`. Also fixed: in an early-return branch, a bind typed as a spawned
  class (`c = List.at(xs, i) as Box`) didn't record the instance, and `c.get()` was compiled as
  a send to an address that didn't build (`genRustBranchBind`).
