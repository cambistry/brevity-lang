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

Two questions for the user (2026-12-04), each changing what the board reads:

1. **The filter** matches every card's slug and title (`matches` in `__main__.bv`). With windowed
   Columns no titles outside the windows are held. (a) While a filter is set, each Column reads
   every title of its list (a full read, only while filtering); (b) the filter matches slugs
   only. Leaning (a).
2. **The window's height.** Cards wrap (`heightsOf!`), and scrolling (`scrollTop`, `topOf`), the
   cursor and `rowAtY!` use the heights of the cards above. Leaning: the view writes each Column
   `height` = its body lines (a card is at least one line), measures only the cards it gets, and
   keeps a column's top as a card index.

Settled here, unless told otherwise: the `rejected` mark stays for the cards shown (a title reads
the whole file already, so the body costs no extra read); a Column's rows carry what a card
shows (title, created, commit, rejected) from that one read; the peek and the print read once.

Done: nothing; worktree `.worktrees/the-bv-board-s-columns-watch-only-the-tickets-they-show`
made from main at 66c26e74. Next: the answers into this ticket, then Column in
`kanban/bv/model/board.bv` as `notes/reactive-reads-2026-12-04.md` "The case, written" has it.
