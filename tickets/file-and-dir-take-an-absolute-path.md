---
created: 2026-12-16
---
# `File` and `Dir` take an absolute path

`File(path)` and `Dir(glob)` take `./` and `../` from the file that names them and `/` from the
app's root (opre/file.mjs, opre/dir.mjs; notes/file-and-dir-are-host-services-2026-11-29.md). A
path a program is given on its command line is outside the app: the board's folder in
`board-should-take-a-file-path-and-run-multiple-instances`, built as
`"#{Command.cwd}/#{board}"`. They need a form for a path from the file system's root.

## Decisions (2026-12-16)

- **`/` in `File` and `Dir` is the file system's root.** `File("/Users/ada/boards/x/columns")`,
  `Dir("#{Command.cwd}/#{board}/tickets/*.md")`. A path from the command line, or one handed to
  Git or a shell, is the same string a File takes: one spelling per folder.
- **The app's root has no spelling in `File` and `Dir`:** `./` and `../` from the file cover an
  app's own files. Should something want the root, `Application.root` (an absolute folder) is
  the shape, not a path form.
- **`use` paths keep `/` as the app's root** (`use Process = "/system/process"`): they name actors
  in the app, not files.
- **A File's and a Dir's `path` read is its absolute path.**
- **Trust: any program may open any absolute path,** as a Node script may. A capability model is
  `file-and-dir-reach-only-what-the-host-grants` (To Do).

## Work

- `/` the file system's root in `File` and `Dir` alike (a glob's base too), on every target (the
  host answers them); the two `File("/…")` fixtures in `__tests__/opre/files` move to `./`.
- `path` answers the absolute path.
- The note: notes/file-and-dir-are-host-services-2026-11-29.md and its successors say `/` is the
  app's root; a dated note supersedes that for File and Dir.
- A representative per absolute path, shared with one reached relatively.
- Tests: read, write and a Dir's names through an absolute path outside the app, on js, erlang
  and rust through opre.
