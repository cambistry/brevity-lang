---
created: 2026-12-02
---
# Profile the bv board: where its time goes

The bv board (`opre run kanban/bv`) is noticeably less snappy than board.mjs (the user,
2026-12-02). Measure before changing anything:
- each key's time from keypress to paint, for a cursor move, a grab and drop, and startup;
- the messages each sends, by actor and op;
- the file reads and hashes one write costs (opre/dir.mjs and opre/file.mjs).

Suspects, from the code: Tickets reloads every ticket on any change (one message and read per
file); Dir re-reads and hashes every file of a glob on a watch event; each key is a chain of
awaited cross-actor sends, each escaping, packing and checking its values; every paint builds
the whole screen.

Done when: the numbers are in this ticket, the hot spots are named, and each is filed as its
own fix.
