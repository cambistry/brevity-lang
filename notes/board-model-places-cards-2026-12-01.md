# The board's model places cards in columns — 2026-12-01

Decided in discussion. Builds on `board-parts-are-actors-2026-12-01.md`. The bv board builds
toward the running board (`kanban/board.mjs`): where they could differ, it does what that does.

## The model is an actor

`kanban/bv/board.bv`, reached with `use Board = "./board"`. It holds the columns, left to right,
each a `Column(slug: Text, name: Text, cards: List[Text])`: a card is a ticket's slug.

## Columns

1. Those of the columns file, in its order: a status, then the column's name (the status when
   the line gives none).
2. One for each status that has a list the columns file doesn't name, in order of status, named
   `?<status>`.
3. `(unfiled)`, only when there are tickets for it.

## A card's column is its list

A card is in the first column whose list names it, in the list's order. A ticket no list names
is unfiled: newest first, those of one day by slug. A ticket's front-matter `status` plays no
part: a column lives only in `.kanban/lists/`, so the board and the tools that move cards
(`claim.mjs`, `land.mjs`) have one record to agree on. A slug a list names with no ticket file
is still a card.

## Moving a card

`Board.place!(card, to, at)` is one message to the lists actor (`Lists.place!`): the card out of
every list that holds it, and into the column's list at a row (a row past the end is the end).
One actor does both, so no reader sees the card in neither list. A move writes list lines and
never the ticket file.

## Kept current

The model arranges again when a list changes (`sub Lists.changes`) or the tickets are read again
(`sub Tickets.changes`), on disk or through the board. Both are counts in a public cell.

## Open

- A view's cursor and scroll for each column (the speculative `Column` held them) belong to the
  views, not the model.
- What a view subscribes to: the counts stand in for a subscription to the value itself.
