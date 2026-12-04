---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/fc4504048db2447152ea92ea94837bba8ca137d7
---
# The board makes, deletes and copies a ticket

`n` prompts for a title and makes a ticket in the cursor's column (inbox when that is no known
status), its slug from the title, refused when the slug is taken (`newTicket`, `slugify`,
`Tickets.create!`). `d` deletes the ticket under the cursor after a y/n (`deleteTicket`). `c`
copies its title (`copyTitle`). `r` reads the board again. Each says what it did on the message
line.

Split from `the-board-s-terminal-views-and-keys` (2026-12-01). The bv board builds toward the
running board: `kanban/board.mjs` is the reference for what it does, key by key, and its tests
(`kanban/__tests__/`) for the cases. Under `kanban/bv/`, a substantial part in a file of its own
(`notes/board-parts-are-actors-2026-12-01.md`), tested through the opre host.
