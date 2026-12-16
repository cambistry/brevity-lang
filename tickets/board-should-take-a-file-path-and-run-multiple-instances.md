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
- **Its sync settings are in `<board>/.config`:** what it needs to pull from and push to the
  GitHub sync branch (the remote and the branch). Its format: leaning the plain `key value` lines
  of `columns`. (2026-12-16)
- **One process per board:** each board's actors hold its state. (2026-12-16)

## Blocked

Waits on one question (2026-12-16): **what a relative board location is relative to, and which
service gives the folder.**

- The user's answer: a relative location on the command line; an actor gets a folder and
  concatenates. Is it `Command`, or a `use Application`?
- Suggested: relative to the folder `opre run` was run from (as any CLI path is), not the app's
  root. One source, several boards: `~/code/kulakanban` runs this checkout's `kanban/bv` with its
  own `.kanban` beside it; from the app's root that board is `../../../kulakanban/.kanban`.
- So the folder is the invocation's, `Command.cwd` (`should-command-answer-the-folder-it-was-run-from`,
  To Do), beside `args`. An `Application` service would be for what belongs to the app whatever
  the command line (its root folder; `program` could move there): not needed here.
- Either way `File` and `Dir` must take an absolute path (today only `./`, `../` and `/` from
  the app's root), and the model actors' literal `../../../.kanban/…` paths become
  `"#{board}/tickets/*.md"`, the folder passed down to them.

Done: nothing on a branch yet. Next: once answered, a worktree from `main`, `Command.cwd` and
absolute paths in File/Dir (or their own tickets first), then the board's paths made runtime.
