---
created: 2026-12-02
---
# The bv board files a ticket from a fault

notes/board-faults-2026-12-02.md, (3). The latest fault in `.scratch/faults.log` becomes a
ticket in Exterminate, its log entry in the body. The same actor, op and message file one
ticket, not one per occurrence. How it's asked for (a key on the board, or
`opre run kanban/bv --faults`) is open. Needs `opre-keeps-every-fault`.

## Blocked

Waits on `opre-keeps-every-fault` (claimed by another station): the fault log this reads. Nothing built.
