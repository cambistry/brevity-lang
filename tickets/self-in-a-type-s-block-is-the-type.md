---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/self-in-a-type-s-block-is-the-type
---
# `self` in a type's block is the type

Design: `notes/a-type-s-block-is-a-singleton-2026-12-07.md`. After `a-type-s-block-is-a-singleton`.

In a type's block, `self` names the type:

```brevity
type TicketFile(Text) {
  @body = (self(t)) -> { … }                  \ a type pattern: opens a TicketFile
  @title = (d self) -> heading(body(d))       \ a type: d is a TicketFile
  @wrap = (t Text) -> self("---\n#{t}")       \ builds one, as TicketFile(…) does
}
```

`self` is the type wherever it appears in the block, including a type's block nested in an
actor. It answers `type-patterns-2026-12-06.md`'s open "a word for a type's own name": update
that note's Open list. js, erlang and rust; tests for each of the three uses, nested in an actor
too, and the board's `TicketFile` using it.

Its lone form, `@body = self(t) -> { … }` with no parens, is this ticket's too: the parser
takes a lone `Name(…) ->` as the param (`typePatternParamAhead`, from
`a-lone-type-pattern-param-takes-no-parens`); `self` joins it here.

## Lands after

The branch is built on `t/a-type-s-block-is-a-singleton` (in Review) and carries its commit.
Land that first; a rebase then drops it from this branch. Landing this one first lands both.

## Done

The parser reads `self` in a type's block as the type's name, so every use follows: a param's
type, a type pattern (alone with no parens, or beside other params) and a construction, in a
type's block nested in an actor too. Tests: `__tests__/types/type_block_members.test.js`
(second describe), js, erlang and rust. The board's `TicketFile` uses it, and
`type-patterns-2026-12-06.md`'s open item is settled.

## Blocked

Landing waits on the user (2026-12-08). The branch carries a commit "Only a tuple spreads into
parens, for now; a ticket's own follow-ups go to To Do" (`memory/workflow.md` and
`notes/tuple-is-a-form-2026-12-07.md`), which isn't on `main`. Its note hunk rewrites the "What
spreads" paragraph that the main checkout has uncommitted edits to, worded differently, so
landing would overwrite or conflict with them. Wanted: commit (or discard) the working edit to
that note, then say which wording wins; the memory hunk (follow-ups to To Do, several claims, a
released claim back to Queued) lands as it is unless told otherwise.
