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

What the copy does as it grows: drop the texts of files no longer at the head (a sha the head's
tree doesn't name), keep only what the board shows (a ticket's head, not its body), or a store
with more room (IndexedDB, behind the same Storage service). And whether `put!` on a full store is
an exception or a `false` kept.
