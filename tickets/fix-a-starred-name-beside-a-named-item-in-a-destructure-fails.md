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

## Done

Commit 7cc5dc53c on `t/fix-a-starred-name-beside-a-named-item-in-a-destructure-fails`.

- **Cause:** src/parser.js `cellDestructureAhead`, which decides a statement is a destructure declaring a cell, scanned only positional items (`a`, `a T`, `_`, a cell) to its `=`. A named item (`:n`, one `SIGIL` token, or `n: m`) ended the scan, so at file level the statement was read as a bind and stopped at its comma, and in a body `a` was never declared.
- **Fix:** the scan takes named items too, typed or not. And a named item may bind a cell, as the ticket's "each name a cell or a value as written" asks: `:q *Integer` and `n: m *Integer` parse as `{ key, name, type, cell: true }` (`parseDestructureItems`), the key kept apart from the name, since the body's lowering (`lowerCellDestructures`) renames a cell's local to `<name>__cell`.
- **Ticket's example:** `@g!` is refused (`never writes`): a local cell's write isn't the actor's. The test's is `@body`. A body's `:n` beside the file's `n` is refused as a rebind, so the body destructures another reply.
- **Test:** `__tests__/destructure/named_cells.test.js` (a file of its own: `destructure/file_level.test.js` is edited by `t/fix-erlang-a-class-s-function-destructuring-a-file-level-tuple-binding-doesn-t-build`, in Review): at file level `a *Integer, :n`, `b Integer, n: m *Integer`, `c *Integer, :q *Integer`, read and each cell written; in a body `x *Integer, :p` and `y Integer, n: z *Integer`.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `@file`: `a + n` | 3 | 3 | 3 | (test) |
| `@fileSet!`: `a <- 5`, `m <- 100`, `q <- 7`, then `a + m + b + c + q` | 142 | 142 | 142 | (test) |
| `@body`: `x *Integer, :p = g(1)`, `x <- 3`, `x + p` | 6 | 6 | 6 | (test) |
| `@bodyKey`: `y Integer, n: z *Integer = f(1)`, `z <- 9` | 10 | 10 | 10 | (test) |
| `destructure\|parallel_cells\|cell`, 4 targets; front; js | 20506, 6048, 5139 passed, shuffled | | | |
