# `/` in File and Dir is the file system's root — 2026-12-16

Decided in ticket `file-and-dir-take-an-absolute-path`. Supersedes, for `File` and `Dir`, the line
in `file-and-dir-are-host-services-2026-11-29.md` that reads `/` from the app's root. Paths keep
`./` and `../` from the file that names them.

## Why

A program is handed paths from outside: the board's folder on its command line
(`plover run kanban/bv <board>`, read from `Command.cwd`), and it hands paths on, to Git and a shell
(`Git.run!(dir: …)`). Those are file-system paths. With `/` the app's root, an absolute path from
the command line would open a folder under the app, silently, and a program would hold each folder
in two spellings: one for File, one for everything else. With `/` the file system's root, a path
is one string wherever it goes:

```brevity
use Command, Dir
board = "#{Command.cwd}/#{List.first(Command.args)}"
tickets = Dir[TicketFile]("#{board}/tickets/*.md")
```

## Decisions

- **`/` in `File` and `Dir` is the file system's root.** A Dir's glob takes it too, its base the
  absolute folder before the first wildcard.
- **The app's root has no spelling in File and Dir.** `./` and `../` from the file cover an app's
  own files. Should something want the root as a value, `Application.root` (an absolute folder) is
  the shape, not a path form.
- **`use` paths keep `/` as the app's root** (`use Process = "/system/process"`). They name actors
  in the app, not files: a namespace of their own, as a URL's path is.
- **A File's and a Dir's `path` read is its absolute path**, the same whichever app asks.
- **Any program may open any absolute path,** as a Node script may. What a host grants is open:
  `file-and-dir-reach-only-what-the-host-grants`.
