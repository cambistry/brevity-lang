---
created: 2026-12-31
branch: t/fix-a-hole-reading-a-param-says-the-param-is-not-defined
---
# Fix: a hole reading a param says the param "is not defined"

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :p = HTML
row = (i Integer) -> <p>{{ i }}</p>
document.body().append!(row(1))
```

fails with `'i' is not defined`, and so does `{{ "#{i} of #{n}" }}`, where only a snapshot reads `i`. `i` is defined; the hole, lifted to an actor function, has lost it.

Expect: a hole reads only its actor's state (notes/live-text-holes-2026-12-05.md), so `{{ i }}` is refused saying so: a hole can't read `i`, a name of the function it's written in, and `#{ }` reads it once. A `#{ i }` snapshot inside a hole is kept in a hidden cell, as the note's "A snapshot of a changing cell" says, and compiles.
