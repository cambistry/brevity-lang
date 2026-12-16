---
created: 2026-12-15
---
# `Command` answers the folder it was run from

Decided 2026-12-16: `Command` answers **`cwd`**, `Text`, the absolute folder `opre run` was run
from, beside `args` and `program` (notes/command-is-a-host-service-2026-12-15.md, which kept it
out until now). A relative path in `args` is read from it, as any command-line path is:

```brevity
use Command
board = "#{Command.cwd}/#{List.first(Command.args)}"
```

Blocks `board-should-take-a-file-path-and-run-multiple-instances` (one app source, several
boards, each named on its command line).

## Work

- `cwd` in `Command`'s document (a read, `Text`) and the host's answer: `start` takes it as it
  takes `args` (the real `process.cwd()` from `opre run`, a stand-in in tests).
- The note: `cwd` moves from "Out" into the shape.
- Tests: `cwd` replied, with its `ty`, on js, erlang and rust through opre, and as a
  destructured read (`use :cwd = Command`).
