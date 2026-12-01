---
created: 2026-12-01
---
# A destructure at file level binds cells

At file level `a, :n = f()` doesn't parse ("Expected a line break or ';' after a statement, got
COMMA"), for any value. In a function it binds locals. Met with
`tickets, :path = Dir[TicketFile]("../tickets/*.md")` (`notes/dir-names-entries-and-path-2026-12-01.md`),
which works in a function; `:path = tickets` works at file level.

Want: a file-level destructure binds each name as a cell, as `a = f()` does, or a decision that
it isn't a form.
