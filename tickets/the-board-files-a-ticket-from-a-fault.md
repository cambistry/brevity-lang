---
created: 2026-12-02
---
# The bv board files a ticket from a fault

notes/board-faults-2026-12-02.md, (3). The latest fault in `.scratch/faults.log` becomes a
ticket in Exterminate, its log entry in the body. The same actor, op and message file one
ticket, not one per occurrence. How it's asked for (a key on the board, or
`opre run kanban/bv --faults`) is open. Needs `opre-keeps-every-fault`.

## Blocked

Its dependency landed (`opre-keeps-every-fault`; the message line, `the-board-says-when-a-fault-happens`).
Question for the user: how is it asked for? Leaning: a key on the board, `b`, which files the
fault the message line shows, so the person filing has just seen it; its ticket's title is
"Fault: <actor>, <op>: <reason>", its body the log entry with its stack, deduplicated by actor, op
and reason against the open tickets' titles. The other way, a command (`opre run kanban/bv
--faults`), files without the board, after a crash. Nothing built.
