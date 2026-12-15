---
created: 2026-12-14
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
