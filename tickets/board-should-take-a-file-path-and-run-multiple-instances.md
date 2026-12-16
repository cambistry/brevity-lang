---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/board-should-take-a-file-path-and-run-multiple-instances
---
# board should take a file path and run multiple instances

opre run kanban/bv should take the path of the board's directory (.kanban).

Use the new System.args feature to obtain.

Want: Run multiple boards from the same application source.

This will require a github config file at the least.

## Decisions

- **The board's location is positional, and always given:** `opre run kanban/bv <board>
  [--print …|--watch …]`. No default. (2026-12-16)
- **A relative location is read from the folder `opre run` was run from:** `Command.cwd`, the
  board's folder `"#{Command.cwd}/#{board}"` (an absolute `board` as it is). Not `Application`:
  the folder is the invocation's. (2026-12-16)
- **Its sync settings are in `<board>/.config.yml`,** YAML: what it needs to pull from and push
  to the GitHub sync branch (the remote and the branch). (2026-12-16)
  - Read by hand in Brevity, no YAML parser ported (2026-12-16): a File codec in the board for
    the subset it needs, a flat mapping of `key: value` lines (comments and blank lines skipped,
    anything else an error naming the line).
- **One process per board:** each board's actors hold its state. (2026-12-16)
- The model actors' literal `../../../.kanban/…` paths become the board's folder, passed down to
  them.
- Out: the board's own files (`columns`, `lists/`) as YAML: `the-board-s-files-as-yaml` (Inbox).
- Built: the board's folder is `model/place.bv`, read by each model at file level. It holds
  nothing; its `folder` and `rest` read `Command` when asked. `.config.yml` keys are `remote`
  and `branch` (defaults `origin`, `kanban`). Any other key, or a line of any other shape, is a
  sync status naming the line, and nothing syncs until it's mended. The file is read before each
  sync or poll. (2026-12-16)

## Done

- `model/place.bv`: the board's folder (`folder`) and the arguments after it (`rest`), read from
  `Command` when asked. A relative folder is read from `Command.cwd`. A first argument that is a
  flag (`--print`) is no folder.
- `__main__.bv` and `model/{lists,tickets,claims,sync}.bv`: every `.kanban` path is the board's
  folder. With no folder, or a flag where it goes, the board prints its usage and ends 2. A folder
  that holds nothing, or isn't there: `board: no board at <folder>`, and it ends 1. No worktree:
  the setup, naming the folder.
- `model/sync.bv`: the remote and branch come from `<board>/.config.yml`, read before each sync
  or poll (`configure!`). It makes the File inside `configure!`, working around
  `js-a-child-actor-s-file-level-service-made-and-read-only-in-a-function-hangs` (Exterminate).
  Its messages say "the board" where they said `.kanban`.
- `npm run board` passes `.kanban`, and `profile-bv.mjs` passes its copy. The README documents
  `<board>` and `.config.yml`.
- Tests: every bv test passes its board's folder.
  - `start.test`: usage with no board and with a flag, a folder that holds nothing, the setup
    naming the folder, and a relative board read from `cwd`.
  - `sync.test`: the `.config.yml` case (remote `hub`, a quoted branch, comments, a malformed line,
    an unknown key).
- `npm run test:board`: 301 passed, `print.test` on js, erlang and rust included. Then
  `start.test` alone, 8 passed, after its last three cases were added.
- `~/code/kulakanban` runs a copy of `kanban/` on this checkout's opre: it needs its board's
  folder on its command line once this lands.

### Probed

`opre run --target <t> kanban/bv …`, from the checkout's root:

| args | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `.kanban --print active` | exit 1, "needs a terminal" (`.kanban` taken as the mode) | same | same | prints, exit 0 | prints, exit 0 | prints, exit 0 |
| `<abs>/.kanban --print active` | exit 1, as above | same | same | prints | prints | prints |
| (none) | exit 1, "needs a terminal" | same | same | usage, exit 2 | usage, exit 2 | usage, exit 2 |
| `--print active` | prints, exit 0 | prints | prints | usage, exit 2 | usage, exit 2 | usage, exit 2 |
| `nowhere --print active` | exit 1, "needs a terminal" | same | same | "no board at …", exit 1 | same | same |

Before the "no board" check, `nowhere` gave `opre: undefined` on js, hung on erlang and panicked
on rust: fixed.

The sync over a scratch origin, with `.config.yml` (status and the clone's log), on the branch:

| `.config.yml` | js | erlang | rust |
|---|---|---|---|
| none | "order pushed" | same | same |
| comments, `'origin'`, `"kanban"` | "order pushed" | same | same |
| `colour: red` on line 2 | "sync: .config.yml line 2 names `colour`: it knows remote and branch", nothing committed | same | same |
| `remote origin` | "sync: .config.yml line 1 is no `key: value`", nothing committed | same | same |

`main` reads no `.config.yml`. Not probed: the TUI on erlang and rust, which no test drives
there. Its start path is the one the table runs, `print!` aside.
