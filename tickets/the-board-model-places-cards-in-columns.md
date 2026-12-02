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
