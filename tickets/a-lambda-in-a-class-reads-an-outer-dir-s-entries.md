---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/f79740a579996f760bd723082ceb6afbca8d3cd1
---
# A lambda in a class reads an outer Dir's entries

Blocks `the-bv-board-s-columns-watch-only-the-tickets-they-show`.

```brevity
use Dir
type TicketFile(Text) { title = (d TicketFile) -> { t Text = d; t } }
tickets = Dir[TicketFile]("../.kanban/tickets/*.md")

C = *(lines *Text) -> {
  @t = {
    r List[Text] = List.map(["a"]) (s) -> { tickets["#{s}.md"].title }
    return r
  }
}
```

fails "'tickets[…]': its receiver has no '[]'" (compiled through opre). The same `@t` at file
scope compiles, and so does `{ tickets["a.md"].title }` in the class's own function: only a
lambda inside a class loses the outer name's type.
