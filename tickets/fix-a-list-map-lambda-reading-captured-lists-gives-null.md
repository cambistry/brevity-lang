---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/1ec26dd3dfe8394aa4d7f77e5bd01b2ef1b4d64c
---
# Fix: a `List.map` lambda reading the function's local lists gives `null` elements (js)

Found writing `bv-tickets-reads-each-ticket-once`. In `kanban/bv/model/tickets.bv`:

```brevity
relist! = (ns List[Text]) -> {
  heldSlugs List[Text] = List.map(all) (t Ticket) -> { t.slug }
  held List[Ticket] = all
  all <- List.map(ns) (n) -> {
    slug = slugOf(n)
    i = List.index_of(heldSlugs, slug)
    t Ticket = if i >= 0 { List.at(held, i) } else { ticketFrom(slug) }
    t
  }
}
```

left `null`s in `all` (a later `t.slug` failed "Cannot read properties of undefined"). The same
body as a `repeat while` loop works. Suspect the lambda's read of the captured `held` (or the `if`
with a call in one branch inside a lambda). Find the minimal form, fix it, and test it on js,
erlang and rust.
