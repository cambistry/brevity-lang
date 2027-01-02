---
created: 2026-12-30
branch: t/fix-a-starred-name-beside-a-named-item-in-a-destructure-fails
---
# Fix: a starred name beside a named item in a destructure fails

Found working `a-file-or-class-name-with-no-star-can-be-written` (2026-12-30, `main` 748ed2e87).

Problem: a destructure declaring a cell (`a *Integer`) parses only beside positional items
(`a *Integer, n Integer = 1, 2`, `operators/parallel_cells.test.js`). Beside a named one it fails:

```brevity
f = (k Integer) -> { return k, n: k + 1 }
a *Integer, :n = f(1)                 \ file level: "Expected a line break or ';' after a statement, got COMMA"
a *Integer, n: m Integer = f(1)       \ the same

@g! = {
  a *Integer, :n = f(1)               \ in a body: "'a' is not defined"
  a <- 3
  return a + n
}
```

Expect: a starred name takes its place in any destructure, beside named items too, at file level
and in a body; each name a cell or a value as written. A runtime test on every target.

`destructure/file_level.test.js` destructures two positionals for its written `a` until then.
