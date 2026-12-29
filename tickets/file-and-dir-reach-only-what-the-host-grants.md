---
created: 2026-12-16
---
# `File` and `Dir` should reach only what the host grants

Follow-up of `file-and-dir-take-an-absolute-path`.

Today: that ticket lets any program open any absolute path (decided 2026-12-16), as a Node script
may. Before that, a program reached only its own app's files.

Expect: a program reaches only what the host grants it; how is not decided.

## Open

- What a program may reach: its app's folder, what the command line names (the board's folder,
  `opre run kanban/bv <board>`), folders granted by a flag (`--allow <dir>`), or a manifest the
  app ships.
- Read and write granted apart?
- What a refused path replies: proposed, `ex` `{ $new: 'denied' }`, as `path` is for a malformed one.
