---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-board-keeps-front-matter-fields-it-doesn-t-know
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

## Done

- **kanban/bv/model/tickets.bv:** `set @front_matter` reads the lines the file holds and `head`
  writes each field it knows in its own line's place: set, or dropped when cleared; a field it
  knows and the file didn't hold goes at the end, in the fields' order. Every other line is kept
  as written, in its place. `b`, `a`, a move into Accepted and a child's drop into Won't Do all
  write through it.
- **Tests:** `tickets.test.js`, a ticket holding `other: x` first: `set_blocked!`,
  `set_assigned!` (what `a` and a move into Accepted call) and `set_children!` set, change and
  clear their fields, `other: x` and every line's place kept. `children.test.js`: a field added
  goes at the end (`children: k4` then `blocked: design`). `npm run test:board`: 336 passed.
- **Met on the way, filed:** `a-local-lambda-s-call-passed-as-an-arg-is-not-its-value`
  (Exterminate): `head`'s first draft called a local lambda as `List.index_of`'s arg, and every
  known line read as unknown.

### Probed

| Shape | main | branch |
|---|---|---|
| `b` on a ticket with `other: x` | `other: x` erased | kept, in its place |
| `blocked: design` changed to `paused` | rewritten, order rebuilt | changed in its line |
| `a`, then cleared | erases unknown lines | `assigned:` added at the end, then dropped; the rest kept |
| `children` edited to one, then to none | erases unknown lines | changed, then dropped |
| a new ticket (`n`) | `created:` alone | the same |

Main's cells: the same test run on main's board (its first step drops `other: x`) and its code.
Not probed: a front matter whose fence isn't closed (read as none, as before).
