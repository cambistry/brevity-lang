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

## Probe (2026-12-04)

On opre, after `a-read-on-a-class-instance-made-answering-a-sub-goes-out-as-a-sub`: the tickets
model holds a `Column` per status (a class: `@cards`, `@offset`, `@height`, `@rows` mapping the
window's slugs to titles), with `@fill!`, `@window!(status, offset, height)` and `@rows(status)`
reading the status's Column, named or from a List. The view subscribes to
`Tickets.rows(status)` (a positional arg: a named one is unhandled). Only the window's tickets
are read; an edit inside it publishes, one outside reads nothing. Building the Column from the
view (`Tickets.Column(…)`, a public class from another file) fails on opre. A ticket that leaves
the window is sent `$unsub`, but Dir still reads its file when it changes (it keeps any entry
it read current).

## Blocked

On `a-write-in-a-branch-or-loop-re-answers-the-functions-that-read-the-cell`: Column's `fill!` and
`window!` write only when the value changed (`if … { @top <- top }`), and on js a write in a branch
doesn't re-answer `@rows`, so the view's `Tickets.shown` pushes stay `[]`.

Done on `t/the-bv-board-s-columns-watch-only-the-tickets-they-show` (WIP 53cca068):
- model/tickets.bv: the read-everything machinery (`all`, `relist!`, the change queue, `@newest`,
  `@find`, `@read!`) is gone. `TicketFile` has `title` and its `set`, `ticket(d, slug)`, `heading`,
  `rejection`. `Column` (a class: `@cards`, `@top`, `@height`, `@rows`, `@matching(words)`) per
  status, in `statuses`/`columns`; `@fill!(statuses, cards)`, `@window!(status, top, height)`,
  `@filter!(words)`, `@shown` (each window's rows, or every match while filtering),
  `@tickets(slugs)` (a one-off read), `@unfiled(filed)` (reads `created` only of tickets no list
  holds), `@changes` (the listing).
- model/board.bv: the unfiled column from `Tickets.unfiled(filed)`; each arrange calls
  `Tickets.fill!`.
- view: a cache of the shown tickets (`held!`, from `sub Tickets.shown`); `titleOf` gives the slug
  until a ticket is read, the not-found note for a title ""; `window!` writes each painted
  column's `status top height` where it changed, `0 0` for a column no longer painted; the filter
  goes to the model (`filtered!`), its matches come with `shown`, the cursor following then
  (`refocusing`); `onBoard` replaces the all-tickets slug list. print.bv reads its cards' tickets
  once (`Tickets.tickets`); peek reads the body only.
- Workaround: member calls out of repeat bodies (`fillOne!`, `windowOf!`):
  `a-member-call-is-a-statement-in-a-repeat-body` (Inbox).

Next: once the write fix lands, rebase, run `npm run test:board`, and update the tests that
encode the read-everything model (kanban/bv/__tests__/tickets.test.js: `all`, `loaded`,
`newest`, `find`; board.test.js; print.test.js) and the filter test's lines where a missing
ticket matched its not-found note (it matches by slug now).

