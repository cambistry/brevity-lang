---
created: 2026-12-04
---
# The bv board's columns should watch only the tickets they show

Last of the reactive-reads sequence (`notes/reactive-reads-2026-12-04.md`, "The case, written"); after the tickets it names.

At launch the board reads every file in `.kanban/tickets/` (701, 2.9 MB), whatever its column:
`relist!` in `kanban/bv/model/tickets.bv` reads each name the listing gives. Each ticket is
then a message per list function it passes through, and `@newest` sorts them all at every
arrange.

Want:

- `title` a view of `TicketFile`, with its `set`, beside `body` and `front_matter`.
- A Column per list file: it holds the window's `offset` and `height`, and its rows are the
  titles of the tickets in the window, as the note writes it. The view writes the window and
  subscribes to the rows.
- A ticket outside every window isn't read. One that leaves a window is no longer watched.
- A header's count comes from its list, not from ticket files.
- The unfiled column reads `created` only of tickets no list holds.
- A card's `rejected` mark reads the whole body: settle whether that stays, for the tickets
  shown, or the mark moves to the front matter.
- The print and the peek read what they need once.

The Column's constructor header and its two cells declared on one line are sketches in the
note: `parallel-assignment-declares-public-cells` is the second; write the first with the
forms that exist.

## Blocked

Waits on `a-read-made-answering-a-sub-goes-out-as-a-sub` (claimed next on this station). The
Column's rows only follow the tickets in its window if a read made while answering a `$sub`
goes out as a `$sub`, and a ticket that leaves the window is only let go by that ticket's
`$unsub` cascade. Without it, nothing tells a Column a shown ticket changed.

Question (2026-12-04, 11:10 reorder put this ahead of that ticket): was that deliberate? If so,
the parts that need no reactive reads can go first, as a ticket of their own: `title` as a
`TicketFile` view, a header's count from its list, the unfiled column reading only `created`,
and the print and peek reading once. My leaning: keep this after the core ticket, as written,
and split those parts off only if wanted sooner.

Done: nothing; no worktree. Next: when the core ticket lands, drop this section and start.
