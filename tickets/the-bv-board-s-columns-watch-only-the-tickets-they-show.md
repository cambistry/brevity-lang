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

## Decisions (2026-12-04)

- **Height**, as the note's "The case, written" has it: the view writes each Column's `@height`
  in cards (`List.take(@height)`), as many as the column has body lines (a card is at least one
  line). It measures only the cards it gets, and keeps a column's top as a card index.
- **Filter**: a second function on Column, taking the filter's words, that maps every slug of
  its list to its title and keeps those that match. The view subscribes to it only while a
  filter is set; then every title of the list is read and watched, and the view's `$unsub`
  when the filter clears ends them all (the note's `$unsub` cascade). No special case.
- The `rejected` mark stays for the cards shown: a title reads the whole file already, so the
  body costs no extra read. A Column's rows carry what a card shows (title, created, commit,
  rejected), from that one read. The peek and the print read once.

Worktree `.worktrees/the-bv-board-s-columns-watch-only-the-tickets-they-show`, from main at
66c26e74.

## Forms (2026-12-04)

The note's example needs `->` after a class's params (`*(lines *Text) -> {`), one cell per
declaration, and `List.map(xs) (x) -> { … }`. What blocked it has landed:
`a-subscribed-function-follows-the-cells-of-the-functions-it-calls`,
`a-map-that-is-a-function-s-value-is-used`, `a-lambda-in-a-class-reads-an-outer-dir-s-entries`.

## Blocked

On `a-read-on-a-class-instance-made-answering-a-sub-goes-out-as-a-sub`. The design, probed on
opre (scratch, not committed): the tickets model holds a `Column` per status (a class, cells
`@cards`, `@offset`, `@height`, `@rows` mapping the window's slugs to titles), with `@fill!`
and `@window!(status, offset, height)` and `@rows(status)` reading the status's Column. The
view subscribes to `Tickets.rows(status)` (a positional arg: a named one is unhandled) and
writes the cards and windows. The first value comes; nothing after, as the instance's read is
plain. Building the Column from the view (`Tickets.Column(…)`, a public class from another
file) fails on opre (`window!` unhandled, and `c.height <- 2` compiles as a local child's).
Nothing on the branch yet; it's rebased on main at 397fe667.

With the fix, the probe works on opre with the Column in a named cell or a List: only the
window's tickets are read; an edit inside it publishes, one outside reads nothing. A ticket
that leaves the window is sent `$unsub` (`Dir:1:[a.md]:read`), but Dir still reads it when it
changes (it keeps any entry it read current): settle whether that's this ticket's to fix.

