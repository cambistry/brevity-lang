---
created: 2026-12-15
---
# A `Command` service gives a program its command line

A host service a program `use`s to read the command line it was run with, as it uses `File` and
`Dir`: answered by the opre host itself (`HOST_SERVICES`, `opre/host.mjs`), with no file behind
it. Named `Command`, as in "the command line it was run with"; it leaves room for more than the
argument list (`Args` would name only one of its answers).

```brevity
use Command
mode = List.first(Command.args)
```

```brevity
use :args = Command
statuses = List.from(args, 1)
```

## Shape

Read-only, every reply typed:

- **`args`**: `List[Text]`, the arguments after the app's path, raw and in order. For
  `opre run kanban/bv --print active review`, `["--print", "active", "review"]`.
- **`program`**: `Text`, the app's path as it was given (`kanban/bv`): for usage messages.

The host fills it from what `start()` already takes (`args`). The board's print test passes its
args to `start` that way, so a test sets the command line as it does now. The command line is
fixed for the whole run: the service answers reads only, and could be answered once at startup,
as the browser's injected HTML is.

## Out

- **Parsing.** No flags or options as a map: what `--print` means is the program's. A parser can
  be a Brevity library over `List[Text]` later.
- **Environment variables.** A separate capability with other trust concerns: a service of its
  own (`Env`) if ever wanted.
- **Writes.**

## Work

- `Command` in `HOST_SERVICES` beside `File` and `Dir`: its document (`args`, `program`, reads,
  `writes: false`) and the host's answers, on every target (the host answers it, as it does
  File and Dir, whatever the actor's target).
- `use Command` and `use :args = Command` compile against it; `Command.args` reads with no
  parens, as `Process.args` does today.
- The board reads its args from `Command`: `kanban/bv/__main__.bv` has
  `args = Process.args`, through its own `/system/process` actor
  (`kanban/bv/system/process.mjs`, `args: [{ re: [['%t', 'List', ['Text']]] … }]`). Its `args`
  goes from there, and from its doc comment and tests (`kanban/bv/__tests__/process.test.js`).
  `~/code/kulakanban` copies `kanban/`: the copy follows when this lands.
- Tests: `args` and `program` replied, with their `ty`, on js, erlang and rust, through opre;
  `use :args = Command` binding the read; the board's print unchanged.

## Open

- **`cwd`**: `Text`, the folder it was run from, so a relative path in `args` can be resolved.
  In, or kept out so the service is the command line alone?
- **`use :args = Command` binds a read.** `use :fn = "/path/to/actor"` destructures a function
  (notes/use-as-binding-2026-11-18.md); `args` is a read. Leaning: `args` in the file is
  `Command.args`, read where it's used (it never changes, so a value bound once is the same).
- Under `use … from` (notes/use-from-2026-12-02.md, under investigation) it would be
  `use :args from Command`.
