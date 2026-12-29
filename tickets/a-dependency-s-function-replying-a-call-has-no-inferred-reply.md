---
created: 2026-12-08
---
# Fix: a dependency's function replying another function's call has no inferred reply

Problem: `kanban/bv/model/tickets.bv` has `@slug_of = (title Text) -> slugify(title)`, and
`slugify`'s reply is Text. In `kanban/bv/__main__.bv`, `to = Tickets.slug_of(newSlug)` is refused:
"'to' needs a type: nothing gives its value one". The bind had to be written `to Text = …`
(a5a996b9). A dependency's call is typed through its function's replies, but a reply that is itself
a call to another of its functions isn't followed.

Expect: it is followed, so `to = Tickets.slug_of(newSlug)` compiles, `to` a Text.
