# Command is a service of the host — 2026-12-15

Decided in ticket `a-command-service-gives-a-program-its-command-line`. Builds on
`file-and-dir-are-host-services-2026-11-29.md`: a third service the host provides by a bare name,
beside `File` and `Dir`. Takes the command line off the board's own `/system/process` actor,
where it was `Process.args()`.

## Shape

```brevity
use Command

mode = List.first(Command.args)
```

- **`args`**: `List[Text]`, the arguments after the app's path, raw and in order. For
  `plover run kanban/bv --print active`, `["--print", "active"]`.
- **`program`**: `Text`, the app's path as it was given (`kanban/bv`), for a usage message.
- **`cwd`**: `Text`, the absolute folder it was run from (decided 2026-12-16). A relative path in
  `args` is read from it, as any command-line path is, not from the app's root:
  `board = "#{Command.cwd}/#{List.first(Command.args)}"`. It's the invocation's, so it's here,
  not in a service of the app's own (`Application`, should one be wanted for the app's root).

Named for the command line, not its argument list: it leaves room for another of its answers.
Read-only: the command line is fixed for the run. No file is behind it, and the host answers it
whatever the language of the actor asking.

## Out

- **Parsing.** No flags or options as a map: what `--print` means is the program's. A parser can be
  a Brevity library over `List[Text]`.
- **Environment variables.** Other trust concerns: a service of their own (`Env`) if wanted.

## A destructured read is the read

`use :args = Command` binds `args` to the read, not to a value read once: `args`, wherever it's
used, is `Command.args`. So it is for any member a `use` destructure binds whose every clause takes
no args and writes nothing: as a name in an expression, in a reply's shorthand (`return args`,
`return :args`) and a call's (`f(:args)`). A call of it (`args()`) is a call, as it was. For
`Command` the two readings agree, since the command line doesn't change; for a read that changes,
each use reads it now, as `Command.args` written out would.
