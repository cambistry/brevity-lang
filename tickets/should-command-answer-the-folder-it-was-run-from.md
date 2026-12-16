---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/should-command-answer-the-folder-it-was-run-from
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

## Done

- `cwd` in `Command`'s document (a read, `Text`) and its answer (`opre/command.mjs`): `start`
  takes `cwd` beside `args`, `process.cwd()` by default, so `opre run` gives the folder it was
  run from. Command answers each read its document names, and fails any other `unhandled`.
- The note moves `cwd` from "Out" into the shape.
- Fixed on the way (`main` has it): a `use` destructure of a service the file also `use`s whole
  (`use Command` and `use :cwd = Command`) left the read's receiver without a binding: "No type
  for this Identifier" or "A reply's 'cwd' has no type" in a class's function, a lambda, a
  guard, a reply's shorthand. `readDestructuredReads` (`src/validate.js`) takes the binding the
  first `use` made.
- Tests (`__tests__/opre/command`, js, erlang and rust through opre): `cwd` replied with its
  `ty` from a stand-in; as a destructured read (`use :args, :program, :cwd = Command`); a renamed
  destructure beside a `use` of the whole service (`use cwd: here = Command`); and the process's
  own folder when no stand-in is given.

### Probed

One app, `use Command` and `use :cwd = Command` together, run from the worktree (each reply its
folder, `ty: 'Text'`). `main` refuses the whole app: `'cwd' is not exported by 'Command'`. The
same shapes with `args` on `main` (which has it) compile only at file level; the rest fail as
the fix above says.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `d Text = Command.cwd` in a handler | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| `return Command.cwd` (whole value) | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| file level `top Text = Command.cwd` | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| `return :cwd` (named) | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | no build² |
| `cwd` in a lambda's body | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| `return cwd` in a class's function | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| guard `if (d != "") { return d }`, then a tail | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |

¹ `'cwd' is not exported by 'Command'`; with `args` in its place, every shape but file level fails
to compile (the both-uses gap fixed here).
² `rust-a-named-reply-of-a-service-read-doesn-t-build` (Exterminate), as `return :program` was.

Not probed: a class's block, positional and named args (Command's reads take none), the
deferred path.
