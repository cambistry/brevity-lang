---
created: 2026-12-04
---
# A file's actor should be released when nothing watches it

From the reactive-reads design (2026-12-03/04): a board column watches only the tickets in its
window, so a ticket scrolled off screen is sent `$unsub`. What then becomes of its file's actor?

## Today

opre's File keeps a representative per path for as long as the host runs (`opre/file.mjs`,
`byPath` and `byId`). Nothing removes one. Each holds:

- its subscribers;
- a watcher on its folder, opened at its first `$sub` and closed only when the host closes;
- the file's text as last read (`rep.seen`), and its last version.

There is no unsubscribe, so a file once watched is watched for good. A Dir's representatives
(`opre/dir.mjs`) are kept the same way.

## Expect

Two levels of release, the first needing only `$unsub`:

1. **Nothing watches it: it lets go of what it holds.** At its last `$unsub` a representative
   closes its watcher and drops its text. It keeps its id and its path, so a message to its
   address still reaches it, and it reads the file again then.
2. **Nothing can reach it: it is gone.** Its id and path are kept only because an address
   `File:N` may still be held somewhere as a value. Dropping the representative itself needs
   one of:
   - an address made from the path (`evaluate-path-derived-file-addresses`), so a message to a
     dropped file makes it again, as a file actor exists from its first message
     (`notes/a-file-actor-exists-from-its-first-message-2026-12-02.md`);
   - a count of who holds the address, across actors
     (`notes/escaping-frames-2026-11-23.md` names this cost;
     `release-expired-dom-rep-actors-reference-counting-gc` asks the same of DOM actors).

## To settle

- Whether level 1 is enough for the board, and level 2 is its own ticket.
- A file read once and never watched (the board's print reads every ticket) keeps its text
  until the file changes. Whether a one-off read should keep it at all.
- An id is the count of representatives so far (`byId.size + 1`): removing one would give its
  id to the next. Ids must not be reused.
- One watcher per watched file, each on the same folder and each woken by every change in it.
  One per folder, shared by its watched files, releases as cleanly and costs less.
- The same for a Dir, and for a Brevity file actor nothing subscribes to or holds.
