---
created: 2026-12-28
---
# The board keeps front matter fields it doesn't know

From the review of `a-ticket-lists-its-children` (2026-12-28). The bv board writes a ticket's
front matter whole from `TicketMeta` (kanban/bv/model/tickets.bv: `set @front_matter` builds it
in `head`), which names only the fields it knows. Every line it doesn't know is dropped: on a
board before that ticket, `b` (`set_blocked!`), `a` (`set_assigned!`) or a move into Accepted on a
parent erases its `children:`. Any field added later is erased the same way by every board older
than it, so each new field needs every station's board restarted before it's used.

A board doesn't erase a field it doesn't manage. Writing a field changes that field's line alone:
a known field set or cleared in place (or added at the end when it has none), every other line
kept as written, in its order. kanban/claim.mjs's `withFront` already works this way.

Done when: a bv test of a ticket whose front matter holds a line the board doesn't know
(`other: x`), and `b`, `a`, a move into Accepted and a `children` edit each keep it, and its place;
the fields the board does know still set, change and clear as before.
