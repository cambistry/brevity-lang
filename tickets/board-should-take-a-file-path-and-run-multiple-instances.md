---
created: 2026-12-15
---
# board should take a file path and run multiple instances

opre run kanban/bv should take the path of the board's directory (.kanban).

Use the new System.args feature to obtain.

Want: Run multiple boards from the same application source.

This will require a github config file at the least.

## Decisions

- **The board's location is positional, and always given:** `opre run kanban/bv <board>
  [--print …|--watch …]`. No default. (2026-12-16)
- **A relative location is read from the folder `opre run` was run from:** `Command.cwd`, the
  board's folder `"#{Command.cwd}/#{board}"` (an absolute `board` as it is). Not `Application`:
  the folder is the invocation's. (2026-12-16)
- **Its sync settings are in `<board>/.config.yml`,** YAML: what it needs to pull from and push
  to the GitHub sync branch (the remote and the branch). (2026-12-16)
  - Default, as nothing in the repo reads YAML: a File codec in the board for the subset it
    needs, a flat mapping of `key: value` lines (comments and blank lines skipped, anything else
    an error naming the line). A full YAML reader can replace it.
- **One process per board:** each board's actors hold its state. (2026-12-16)
- The model actors' literal `../../../.kanban/…` paths become the board's folder, passed down to
  them.
- Out: the board's own files (`columns`, `lists/`) as YAML: `the-board-s-files-as-yaml` (Inbox).

## Blocked

Waits on two tickets landing, queued ahead of it:

- `should-command-answer-the-folder-it-was-run-from`: `Command.cwd`.
- `file-and-dir-take-an-absolute-path`: `File` and `Dir` open a path outside the app.

Done: nothing on a branch yet. Next: once both land, a worktree from `main`; the positional
board, its folder passed to the model actors, `.config.yml` read for the sync, and the board's
tests run over a board folder of their own.
