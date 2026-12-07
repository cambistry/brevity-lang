---
created: 2026-12-07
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

## Blocked

Waits on `a-type-s-block-is-a-singleton` landing (in To Do, 2026-12-07). Nothing done yet: no
branch. Next: once it lands, branch from `main` and build the three uses.
