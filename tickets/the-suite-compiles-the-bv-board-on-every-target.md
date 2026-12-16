---
created: 2026-12-14
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-suite-compiles-the-bv-board-on-every-target
---
# npm run test runs the board's suite, and it builds the board on every target

Found reviewing `typed-tree-bindings-and-one-typing-pass` (2026-12-14): its branch refused the
board's `__main__.bv` (an `and` of a name typed `Boolean | null`) while `npm run test` was green.
The suite (js, erlang, rust, dom, browser, opre) compiles no file of `kanban/bv`; the board's own
tests (`kanban/bv/__tests__`) run under `test:board`, which readying a compiler change doesn't run.
The board is the largest Brevity program there is, and a change to the compiler can break it
unseen.

## Scope (the user's, 2026-12-15)

- **The board's tests stay their own project** (`board`, `npm run test:board`): never folded into
  the js, erlang or rust projects (`test:js`, `test:erlang`, `test:rust`).
- **`npm run test` runs it,** as it runs opre's: after the target projects, a run of its own
  (`… && npm run test:opre && npm run test:board`). Readying, refreshing and landing then run it
  wherever they run the suite.

Want:
- `npm run test` runs `test:board` after `test:opre`.
- The board's suite builds every file of `kanban/bv` on js, erlang and rust (codegen, and each
  target's own compiler: `erlc`, `cargo`), failing with the file and the error. Weigh the run
  time: rust's cold build of the board is about 6 minutes; `rust/cache` keeps it while the board's
  code is unchanged, but a compiler change misses it.
- Decide whether it also runs `--print` on each target and compares them (as done by hand for the
  typing ticket: identical, 1058-1060 lines).
- The test-scoping rules that name the projects (`memory/testing.md`, `refresh.mjs`'s choice of
  tests) say that `npm run test` includes the board.

## Done

- **`npm run test` runs `test:board`** after `test:opre`, each a run of its own. The board's
  project stays its own (`jest.config.js`); `memory/testing.md`, `work.md`'s readying step and
  `refreshTestsFor`'s comment (kanban/branch.mjs) say the suite includes it.
- **The board is built and run on every target:** `kanban/bv/__tests__/print.test.js` runs its
  `--print` cases on js, erlang and rust, each expecting the same literal output. Building
  `__main__` builds all 11 `.bv` files of the app (each is reached from it), through each target's
  own compiler; a codegen error names its file, a cargo or erlc failure its file and messages.
  Decided: `--print` is compared on every target, by the same expectations.
- **Its builds are kept** in `kanban/bv/__tests__/.opre-build` (ignored), linked into each run's
  root, so cargo's dependencies stay built.
- **A binary is rebuilt only when its generated code changed** (`opre/built_from.mjs`): `<binary>.from`
  holds the hash of the code it was built from, written once the binary is built. `build` reports
  `built`. This also fixes `opre-an-interrupted-build-marks-its-old-binaries-current` (Exterminate):
  a binary whose build stopped doesn't match its code, and is built again (test in
  `__tests__/opre/build`).
- **Generated code is its source's alone:** five module counters (`fileSeq`, `__tuple_slot`,
  erlang's `LV`/`WireE`, rust's `_lfcall_`) kept counting across compiles, so a file's names
  depended on what the process compiled before it, and 4 of the board's files changed code on
  every rebuild. `src/name_counters.js` restarts them at each program's parse; test
  `__tests__/compile/generated_names.test.js` on every target.
- **A closed erlang host dropped nothing:** a message on its way after `close` hit a null VM
  (`Cannot read properties of null (reading 'stdin')`), found by the print test's second erlang
  run. A closed VM drops it, as a rust actor does, and isn't started again. `host.close()` settles
  once the VM and rust processes have exited, so opre's erlang target test no longer leaves its
  jest worker running.

### Cost (this station, 2026-12-15)

| Board build | erlang | rust |
|---|---|---|
| Nothing kept (cargo's dependencies too) | 31 s | 342 s |
| A compiler change, every file's code changed | 27 s | 338 s |
| A compiler change, the code unchanged | 3.7 s | 2.8 s |
| Kept, nothing changed (the print file whole) | 2.8 s, all three targets |

The second row is filed: `opre-builds-an-app-s-rust-binaries-in-one-cargo-run` (top of To Do).

### Probed

| Shape | `main` | branch |
|---|---|---|
| Board `--print`, js | passes (the suite's only target) | passes |
| Board `--print`, erlang | not built by the suite | passes; a second run in one process passes (failed before the VM fix) |
| Board `--print`, rust | not built by the suite | passes |
| A file compiled again after another (js, erlang, rust) | code differs (`__tuple_slot1`→`6`→`11`) | identical |
| A compiler change, same code: binaries built (erlang, rust) | all 11 | none |
| A build whose beam step failed, then built again | the stale beam reused | the beam built |
| `npm run test` | — | green: 37269, opre 103, board 299 |

Not probed: the board on `main` under erlang and rust (the suite never built it there; the typing
ticket's hand comparison found them identical). The board project's own leaking worker is on
`main` too: filed `a-board-test-leaves-its-jest-worker-running` (Inbox).
