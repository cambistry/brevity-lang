---
created: 2026-12-15
---
# Should `Command` answer the folder it was run from?

Left open by `a-command-service-gives-a-program-its-command-line`, which kept it out
(notes/command-is-a-host-service-2026-12-15.md, "Out").

- **`cwd`**: `Text`, the folder `opre run` was run from, so a relative path in `args` can be
  resolved. In `Command`, beside `args` and `program`, or kept out so the service is the command
  line alone (a service of its own, with `Env`, or nothing)?
- A path in `args` is read from the shell's folder; `File` reads `./` from the file that names it
  and `/` from the app's root. Either way a program needs the folder to open a path it was given.
