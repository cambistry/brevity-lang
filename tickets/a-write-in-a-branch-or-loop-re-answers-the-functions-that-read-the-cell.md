---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/4453a8e9689bf2192d4ced9d20797461c251913c
---
# A write in a branch or a loop re-answers the functions that read the cell

Blocks `the-bv-board-s-columns-watch-only-the-tickets-they-show`: its Column writes its window
only when it changed (`if top != @top { @top <- top }`), and the board's view never hears.

```brevity
Box = *{
  @cards *List[Text] = []
  @fill! = (cs List[Text]) -> {
    if true { @cards <- cs }
  }
  @rows = { @cards }
}
a = Box()
b = Box()
@get = { a.rows() }
@fill! = (cs List[Text]) -> { a.fill!(cs) }
```

A subscriber to `@get` has `[]`, then nothing after `fill!`. On js, a write at a function's top
level (`genLocals`, src/codegen/javascript/statements.js) re-answers each subscription to a
function that reads the cell (`_refCapturedBy`); a write in an `if` branch, a repeat body or a
catch body (`genSetStatement` and the block emitters) tells only the cell's own subscribers.

Want: a write re-answers the functions that read its cell wherever it is in a body, on every
target.
