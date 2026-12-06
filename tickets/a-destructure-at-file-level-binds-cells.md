---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-destructure-at-file-level-binds-cells
---
# A destructure at file level binds cells

At file level `a, :n = f()` doesn't parse ("Expected a line break or ';' after a statement, got
COMMA"), for any value. In a function it binds locals. Met with
`tickets, :path = Dir[TicketFile]("../tickets/*.md")` (`notes/dir-names-entries-and-path-2026-12-01.md`),
which works in a function; `:path = tickets` works at file level.

Want: a file-level destructure binds each name as a cell, as `a = f()` does, or a decision that
it isn't a form.

## Done (2026-12-05)

A destructure at file level binds each name as a cell (notes/body-destructure-binds-cells-2026-12-05.md).
The branch is stacked on `an-object-cell-or-param-destructures-on-erlang-and-rust` (in Review),
which rust needs to read an Object param's named fields: accept that one first, or both.
