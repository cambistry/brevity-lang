---
created: 2026-12-31
branch: t/fix-a-class-s-hole-reading-the-file-s-cell-reads-it-once
---
# Fix: a class's hole reading the file's cell reads it once

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :span = HTML

query *Text = ""

Row = (name: Text) -> *{
  view = <span>{{ name }}/{{ query }}</span>
  @view = () -> view
}

r = Row(name: "one")
document.body().append!(r.view())
@find! = (q Text) -> { query <- q }
```

compiles and shows `one/`. After `find!("tw")` it still shows `one/`. The hole reads the file's `query` with one `$get` (`#outerRead("~query", 1)` on js) and never hears a write. A hole reads only its actor's state (notes/live-text-holes-2026-12-05.md), and here it reads the enclosing actor's without being refused or made live.

Expect: a hole in a class that reads a cell of an actor enclosing it replays on that cell's writes, as one reading its own cell does: the read is a `$sub` to the enclosing cell, on every target. Its first reply is the value now.
