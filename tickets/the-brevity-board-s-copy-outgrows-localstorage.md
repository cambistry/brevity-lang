---
created: 2026-12-27
---
# The Brevity board's copy outgrows localStorage

Follow-up of `the-brevity-board-polls-the-branch-and-keeps-a-local-copy`. The board keeps every
file of `kanban` it reads in the page's localStorage, by sha: about 3 MB for the branch's 1400
files (2026-12-27), against a quota of about 5 MB in WebKit. Past it, `Storage.put!` answers
`{ put!: full }`, which ends the reader that met it (`fetchFile!` keeps the file last, so the
board still shows it); later visits read the files not kept again.

## Decision (2026-12-27, the user)

The copy keeps by column:

- **Done:** the last 30 or so tickets whole, as any other column's; older ones by title alone,
  shown greyed out. A title still needs the file read once (its `# ` line), so an older Done
  ticket is read, its title kept, its text dropped.
- **Nope:** by title alone, as an older Done ticket: each read once (and again when its sha
  changes), its title kept, its text dropped.
- Every other column as now.
- Old shas dropped on each new head (a sha the head's tree doesn't name), so the store stays at
  what the head shows.

"The last 30" is by `lists/done`'s order: a board move puts a ticket at the bottom, so the bottom
30 are the newest.

Open: whether `put!` on a full store is an exception or a `false` kept.
