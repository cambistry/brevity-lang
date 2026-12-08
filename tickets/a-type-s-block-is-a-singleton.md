---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/commit/fa10c6fa4d27a0fc05faa4698a144bd3b0135958
---
# A type's block is a singleton: `@` members, protected helpers, constants

Design: `notes/a-type-s-block-is-a-singleton-2026-12-07.md`.

A type's block follows an actor's rules for its members:

- `@name` is public (`T.name` from outside); a bare `name` is protected (the block and what's in
  it); `#name` is private. `T.name` reaching a member without `@` is a compile error.
- Inside the block, siblings are called by their bare names (`body(d)`); `T.body(d)` still works.
- Views: `@body` / `set @body`. Entries: `@[k K] = …` / `set @[k K] = …`; a bare `[` in a type's
  block is a destructure.
- Constants: `@limit = 10`, `limit = 10`, and destructures, `@a, @b = …`, `[a, b] = …`. Cells
  (`*T`) and `!` and `.` functions stay compile errors (state is open in the note).
- Core namespaces (`Text`, `List`) are unchanged.

Migrate every type block: tests (about 79 blocks in 21 files), the board's `Lines` and
`TicketFile` (`kanban/bv/model/lists.bv`, `tickets.bv`), opre, `LANGUAGE_*.md` and the
`__tests__/**/index.md` docs. The errors in `src/type_namespaces.js` ("holds functions only")
follow. js, erlang and rust.

Tests: public, protected and private members (reached from inside, refused from outside), a
constant of each kind, a sibling by its bare name, an entry and a view with `@`, a bare `[`
destructure in a type's block, and a cell or writer refused.

## Blocked

Landing waits on the user (2026-12-08). The branch carries a commit "Only a tuple spreads into
parens, for now; a ticket's own follow-ups go to To Do" (`memory/workflow.md` and
`notes/tuple-is-a-form-2026-12-07.md`), which isn't on `main`. Its note hunk rewrites the "What
spreads" paragraph that the main checkout has uncommitted edits to, worded differently, so
landing would overwrite or conflict with them. Wanted: commit (or discard) the working edit to
that note, then say which wording wins; the memory hunk (follow-ups to To Do, several claims, a
released claim back to Queued) lands as it is unless told otherwise.
