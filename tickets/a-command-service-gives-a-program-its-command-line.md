---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-command-service-gives-a-program-its-command-line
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

## Decisions

- **`cwd`: kept out,** by default: the service is the command line alone for now. The question is
  filed, `should-command-answer-the-folder-it-was-run-from` (To Do).
- **`use :args = Command` binds the read** (the leaning): `args`, wherever it's used, is
  `Command.args`. So for every member a `use` destructure binds whose every clause takes no args
  and writes nothing: as a name, in a reply's shorthand (`return args`, `return :args`) and a
  call's (`f(:args)`); `args()` stays a call. Written into
  notes/command-is-a-host-service-2026-12-15.md.
- `use … from` (notes/use-from-2026-12-02.md) is untouched: still under investigation.

## Done

- `opre/command.mjs`: `Command`'s document (`args: List[Text]`, `program: Text`, reads) and the
  host's answers; any other op is `unhandled`. In `HOST_SERVICES` beside File and Dir; the host
  routes to its services by one table. `appOf` keeps the path as given, for `program`; `start`'s
  `args` are Command's, and no longer handed to every `.mjs` actor's binding.
- `src/validate.js`, `readDestructuredReads`: after names resolve, a name bound by a `use`
  destructure to a read becomes the read (`Svc.member`), its shorthands too. On `main` a
  destructured read compiled only as a bind's whole value (`xs T = args`); anywhere else
  `args is not defined` (js) or no build (erlang, rust), and erlang's `return :program` replied
  the text `"program"`.
- The board reads `args = Command.args` (`use File, Dir, Command`); `Process.args` is gone from
  `kanban/bv/system/process.mjs`, its doc comment, its fixture and test. `~/code/kulakanban`
  follows when this lands.
- Tests: `__tests__/opre/command`, on js, erlang and rust through opre: `args` and `program`
  with their `ty`, a file-level read, the destructured reads bound, as a function's whole value
  and at file level, and an op Command doesn't answer. The board's print, start and process
  tests pass unchanged but for `args`.
- Note: notes/command-is-a-host-service-2026-12-15.md.

### Probed

A stand-in `.mjs` actor with `Command`'s document (so `main` compiles the same shapes), its
`args` `["x", "yy"]`. `use :args, :program = "./cmd"`, one app of the shapes but the last:
`main`'s app doesn't build on any target, so each of its shapes is that failure.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `xs List[Text] = args` in a handler | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| `return args` (whole value) | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| `List.size(args)` | no build¹ | no build¹ | no build¹ | ✓ `2` | ✗ ex² | ✗ `1`² |
| `program` in a lambda's body | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| file level `line List[Text] = args` | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| call shorthand `Echo.echo(:program)` | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| guard `if (…) { return program }`, then a tail | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| `args()`, a call | no build¹ | no build¹ | no build¹ | ✓ | ✓ | ✓ |
| a class's function: `return program`; `xs List[Text] = args` (own app) | ✗ ex; ✓ | no build | no build | ✓ | ✓ | ✓ |
| `return :program` (own app) | ✗ ex | ✗ `"program"` | no build | ✓ | ✓ | no build³ |
| `use Command`: `Command.args`, `.program`, file level (`__tests__/opre/command`) | — | — | — | ✓ | ✓ | ✓ |

¹ `args is not defined` (js), unbound `Args` (erlang), `cannot find value args` (rust).
² The same with `List.size(C.args)` on `main`: `a-service-read-passed-to-a-list-function-isn-t-its-value`
(Exterminate), which also covers `List.first`, `List.map` (js) and a file-level
`List.first(C.args)` (erlang).
³ The same with `return program: C.program` on `main`: `rust-a-named-reply-of-a-service-read-doesn-t-build`
(Exterminate).

Found writing the tests: two apps in one erlang host share a root module,
`erlang-two-apps-in-one-host-share-a-root-module` (Exterminate); the test starts one host per app.

Not probed: a class's block, a spread `return ...args`, named args to a builtin, the deferred path. A param can't share
a destructured name (the parser reserves it), so no shadowing shape exists.
