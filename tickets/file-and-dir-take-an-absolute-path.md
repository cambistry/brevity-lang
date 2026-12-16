---
created: 2026-12-16
---
# `File` and `Dir` take an absolute path

`File(path)` and `Dir(glob)` take `./` and `../` from the file that names them and `/` from the
app's root (opre/file.mjs, opre/dir.mjs; notes/file-and-dir-are-host-services-2026-11-29.md). A
path a program is given on its command line is outside the app: the board's folder in
`board-should-take-a-file-path-and-run-multiple-instances`, built as
`"#{Command.cwd}/#{board}"`. They need a form for a path from the file system's root.

## Open

- **Its spelling.** `/` already means the app's root. Options: a path from the file system's
  root marked another way (`File.at(path)`, a `file:` scheme), or `/` becoming the file system's
  root and the app's root spelled otherwise. Leaning: keep `/` the app's, and a separate form
  for an absolute path, so no `use` path or existing file changes meaning.
- **Trust.** Today a program reaches only its app's files. Whether an absolute path is open to
  any program, or only one the host grants (a folder named on the command line).

## Work

- The form, in `File` and `Dir` alike (a glob's base absolute too), on every target (the host
  answers them).
- A representative per absolute path, shared with one reached relatively.
- Tests: read, write and a Dir's names through an absolute path outside the app, on js, erlang
  and rust through opre.
