---
created: 2026-12-01
---
# The board's Editor edits a ticket through a scratch file

The real board's Editor, under `kanban/bv/`: `e` writes the ticket's body to its scratch file
(`scratch = Dir("./.scratch/*")`, one per ticket, named by its slug;
`notes/app-scratch-files-2026-12-01.md`), hands the terminal to `$EDITOR`
(`Terminal.hand!`), then writes the edited body back (`tickets[f].body <- edited`, versioned: a
second board's save fails with `conflict`), and removes the scratch file after a clean edit.
`n` creates a ticket at the top of the cursor's column. Design reference:
`kanban/speculative/board.bv` (`Editor`).

Structure (2026-12-01, the user): a substantial class goes in a file of its own under
`kanban/bv/`, reached with `use`, so it runs as its own actor and the board's parts talk across
actors. Less efficient, but the board dogfoods the language, and cross-actor messaging is its heart.
