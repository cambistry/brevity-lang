---
created: 2026-12-15
---
# board should take a file path and run multiple instances

opre run kanban/bv should take the path of the board's directory (.kanban).

Use the new System.args feature to obtain.

Want: Run multiple boards from the same application source.

This will require a github config file at the least.

## Blocked

Waits on `a-command-service-gives-a-program-its-command-line` landing (in Review: it gives
`Command.args`, the ticket's "System.args"), and on these questions:

1. **How does a path from the command line reach `File` and `Dir`?** Every model file opens
   `.kanban` by a literal path at file level (`Dir[TicketFile]("../../../.kanban/tickets/*.md")`
   in `model/tickets.bv`, likewise `lists.bv`, `claims.bv`, `__main__.bv`). `File`/`Dir` take
   `./`, `../` from the file and `/` from the app's root, nothing outside the app. Options:
   - (a) `File`/`Dir` take an absolute filesystem path too, and a relative one in `args` is
     resolved against the folder `opre run` was run from: needs `Command`'s `cwd`
     (`should-command-answer-the-folder-it-was-run-from`, To Do).
   - (b) The host maps a named root (`opre run --root kanban=<dir> kanban/bv`), and the board
     opens `kanban:/tickets/*.md`; no absolute paths in programs.
   - Leaning: (a), with `cwd` in `Command`; the paths become `"#{board}/tickets/*.md"`,
     the board's folder passed down to the model actors (a `use` param or a message).
2. **The argument's form.** A positional path (`opre run kanban/bv <dir> [--print …]`), or a flag
   (`--board <dir>`)? Default when absent: today's `.kanban` beside the repo. Leaning: a flag, so
   `--print`/`--watch` keep their place.
3. **"A github config file at the least": what does it hold?** Today the board finds its repo by
   `git rev-parse` from `../..` and syncs `.kanban`'s own git. Is the config the remote and
   branch to sync (`origin`/`kanban`), the station's name, the columns, or the repo a board
   whose folder isn't a git worktree belongs to? Where does it live: in the board's folder
   (`<dir>/board.json`)?
4. **Several instances at once:** one process per board (each `opre run`), or one process
   serving several boards? Leaning: one process per board, which needs only 1 to 3.

Done: nothing on a branch yet. Next: once answered and the Command ticket has landed, a worktree
from `main` and the paths made runtime.
