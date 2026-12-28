---
created: 2026-12-27
---
# The Brevity board's copy outgrows localStorage

Follow-up of `the-brevity-board-polls-the-branch-and-keeps-a-local-copy`. The board keeps every
file of `kanban` it reads in the page's localStorage, by sha: about 3 MB for the branch's 1400
files (2026-12-27), against a quota of about 5 MB in WebKit. Past it, `Storage.put!` answers
`{ put!: full }`, which ends the reader that met it (`fetchFile!` keeps the file last, so the
board still shows it); later visits read the files not kept again.

## Decide

What the copy keeps. The head alone is the limit: its files are ~3 MB and grow with every ticket
(962 of the 1400 are Done), so dropping old shas only keeps the store from growing past the
head's size, it doesn't keep the head under the quota. The options, in the order they help:

1. **Keep only what the board shows:** a ticket's title and `depends_on` (and a list's lines),
   not its text: tens of bytes a ticket, well under 1 MB for years. The ticket page reads its
   ticket's text itself.
2. **A store with more room** (IndexedDB, behind the same Storage service).
3. **Drop old shas** on each new head (a sha the head's tree doesn't name): needed with either,
   or the store grows by every file a commit changes.

And whether `put!` on a full store is an exception or a `false` kept.
