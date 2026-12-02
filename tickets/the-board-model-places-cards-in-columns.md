---
created: 2026-12-01
---
# The board model places cards in columns

The real board's model, under `kanban/bv/`, on its file layer
(`board-bv-s-file-parts-should-use-file-and-dir-views`): the columns from the columns file
(`File[Lines]`, `#` comments and blanks dropped), a column for any status it doesn't name, each
card in its list's column or its status's, and moving a card: its list lines and its status
written (`tickets[f].front_matter.status!(s)`), the move seen at once through the watches. Design
reference: `kanban/speculative/board.bv` (`Board`, `Column`). Tested through the opre host.

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.

## Blocked (2026-12-01)

Waits on two things.

1. **`js-sends-a-list-field-of-a-typed-value-as-its-cons-cells`** (Exterminate). `@columns`
   replies `List[Column]`, and js sends a Column's `cards` as cons cells. The three tests in
   `kanban/bv/__tests__/board.test.js` state the right wire form and are red for that alone;
   the rest of `npm run test:board` is green. When it lands: `git rebase main`, rerun, land.
2. **A question for the user: does a ticket's front-matter `status` play a part?** The ticket
   text says a card is in its list's column "or its status's" and a move writes its status. The
   running board (`kanban/board.mjs`) and `memory/workflow.md` say a column lives only in
   `.kanban/lists/`: an unlisted ticket is unfiled. **A (my leaning):** lists only; a ticket in no
   list goes in an Unfiled column, newest first; a move writes list lines, never the ticket.
   **B:** as the ticket text says.

Done, on `t/the-board-model-places-cards-in-columns` (WIP commit): `kanban/bv/board.bv` (its own
actor, `use Board = "./board"` in `main.bv`): `Column(slug, name, cards)`, `@columns`, `@load!`
(columns from the columns file, then one per list it doesn't name, `?name`; a card in the first
column whose list holds it), `@place!(card, to, at)`, `@watch.` (arranges again on
`Lists.changes`). `lists.bv` gains `@place!(card, status, at)`: out of every list that holds it,
into the status's at a row. Tests for both.

Next, once answered: place the tickets no list holds (A: an Unfiled column from `Tickets.all`,
newest first, and the watch on tickets too; B: `Ticket` gains `status`, by-status placement,
`Tickets.restatus!` in `@place!`). Then the design note (`notes/`), and land with
`npm run test:board`.

Written around three compiler faults, each filed; restore the plain form as each lands:
`a-lambda-s-value-given-by-a-call-of-a-typed-value-is-the-value` (constructions inline in
`arrange!`), `a-field-of-a-typed-lambda-param-is-typed-where-it-s-read` (`slug Text = c.slug`
before the call), `a-capturing-lambda-beside-a-dir-entry-in-a-function-has-no-arm` and
`a-dir-s-entry-is-used-in-a-lambda` (`drop!` and `repeat while` in `lists.bv`).
