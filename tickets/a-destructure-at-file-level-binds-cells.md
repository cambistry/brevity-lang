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

## Blocked

On `an-object-cell-or-param-destructures-on-erlang-and-rust` (Queued, next).

Done on t/a-destructure-at-file-level-binds-cells (WIP commit): a destructure in an actor's body
(`isDestructureStart`, outside a type block) parses; `lowerBodyDestructures` (parser.js, after
`resolveLoneNames`) makes each name a cell. The value is held once in a hidden cell `d<k>__body`
(a local of the body ends at the first cell set on rust: `blockBindRun`), and each cell is set
from a private taker `d<k>_<name>__body = (v Object) -> { <pattern, locals renamed> = v; return
<name>__body }`. `__tests__/destructure/file_level.test.js` passes on js and erlang; rust fails
on the blocking bug (an Object param's named field is lost).

Next: once the bug lands, rebase, run the test on rust, the full suite, and ready it.
