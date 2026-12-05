---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/0da8aaac7d0e95213aa7d52ef8b87f0c559cec7d
---
# A function whose reply type isn't inferred is seen as silent from another file

In the bv board's tickets model (kanban/bv/model/tickets.bv):

```brevity
tickets = Dir[TicketFile]("../../../.kanban/tickets/*.md")

@has = (slug Text) -> {
  d TicketFile | null = tickets[fileOf(slug)]
  d != null
}
```

The body parses with `d != null` as its implicit reply (an ImplicitReturn of a BinaryExpr),
but the view, another file, calling `known Boolean = Tickets.has(card)`, fails to compile:
"Cannot use the result of 'Tickets.has()' — it is declared as silent (return .)." Written
`found Boolean = d != null` then `return found`, it compiles. The same function in one file,
with `d Text | null`, replies `true`.

So the reply's type wasn't worked out for the file's signature (perhaps the entry read's
type), and a function with no inferred reply is taken for a silent one. It should be either
inferred or a compile error in the declaring file, never "silent" to its callers.
