---
created: 2026-12-02
---
# The bv board files a ticket from a fault

notes/board-faults-2026-12-02.md, (3). The latest fault in `.scratch/faults.log` becomes a
ticket in Exterminate, its log entry in the body. The same actor, op and message file one
ticket, not one per occurrence. How it's asked for (a key on the board, or
`opre run kanban/bv --faults`) is open. Needs `opre-keeps-every-fault`.

## Decision (2026-12-02, the user)

Nobody asks: the board files each fault as it's logged ("just watch and file"). view/faults.bv,
which already watches the log, files each new fault as a ticket in Exterminate, titled
`Fault: <actor>, <op>: <reason>`, its log entry (with its stack) in the body. The slug comes
from the title, so a fault already filed (any status) files nothing again. The message line says
it was filed.

## Blocked

Done and green on `t/the-board-files-a-ticket-from-a-fault` (board suite 189), but it can't land:
the main checkout holds uncommitted edits to every `kanban/bv` file (a sweep dropping local type
annotations that inference covers), and they overlap this branch's `view/faults.bv` and
`model/tickets.bv`. Once that sweep is committed: rebase onto main, write this branch's new lines
in the same style (no annotation on a local inference types), board suite, land with
`--test "npm run test:board"`.
