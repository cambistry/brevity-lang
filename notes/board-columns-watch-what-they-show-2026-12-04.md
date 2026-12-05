# The bv board's columns watch only what they show (2026-12-04)

Builds on `reactive-reads-2026-12-04.md` (a function answering a `$sub` makes its reads `$sub`s)
and `board-parts-are-actors-2026-12-01.md`. Supersedes the tickets model reading every ticket
(`all`, a change queue, `newest`, `find`).

## The model (kanban/bv/model/tickets.bv)

- A `Column` instance per status: its `cards` (slugs, as the board arranges them), a window
  (`top`, a card index; `height`, in cards), `rows` (the tickets in the window, each read from
  its `Dir[TicketFile]` entry) and `matching(words)` (every card's ticket whose slug or title
  holds each word).
- `fill!(statuses, cards)` from the board's arrange; a status the board no longer has keeps its
  Column, with no cards. `window!(status, top, height)` from the view. Each writes only what
  changed, so a subscription is answered again only on a change.
- `shown`: each Column's rows, or, while a filter is set (`filter!(words)`), each Column's
  matches. The view subscribes to it. A ticket in no window is not read, and its changes tell
  no one; while a filter is set, every card's title is read.
- `unfiled(filed)` reads only the `created` of the tickets no list holds. `tickets(slugs)`, `has`
  and `body` are one-off reads (the print, the peek, a carry).

## The view (kanban/bv/__main__.bv)

- It writes each painted column's window, from **one card above** the first shown: whether the
  column scrolls back depends on that card's height, so a retitle there must reach the view.
  Cards below the window don't matter: none of them fits.
- It holds the shown tickets' titles, dates and commits by slug. Until a ticket is read, its
  card shows its slug.
- The filter's matches come from the model with `shown`, and the cursor follows when they
  arrive. A ticket with no file matches by its slug alone, not by its "not found" note.

## Decided against

- A separate filter function the view subscribes to only while filtering (the ticket's first
  decision). One subscription carries both, and the model reads every title only while there are
  words, so the cost is the same and the view has one source.

## Open

- After a `$unsub`, `Dir` keeps reading a file whose entry was subscribed (seen in the probe).
  Reads stop reaching the board, but the file is still read.
