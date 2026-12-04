---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/aed72ff7ffc3e321761e734a045fdabf03cc80e5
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

## Decision (2026-12-01, the user)

**Lists only.** A card's column is the first list that names it. A ticket no list names goes in
an Unfiled column, newest first. A move writes list lines and never the ticket file: a ticket's
front-matter `status` plays no part in placement. This replaces the text above ("or its
status's", "its status written").

## Written around compiler faults (2026-12-01)

Each is filed; restore the plain form as each lands:
`a-lambda-s-value-given-by-a-call-of-a-typed-value-is-the-value` (constructions inline in
`arrange!`), `a-field-of-a-typed-lambda-param-is-typed-where-it-s-read` (`slug Text = c.slug`
before the call), `a-capturing-lambda-beside-a-dir-entry-in-a-function-has-no-arm` and
`a-dir-s-entry-is-used-in-a-lambda` (`drop!` and `repeat while` in `lists.bv`).
