---
created: 2026-12-14
---
# The suite compiles the bv board on every target

Found reviewing `typed-tree-bindings-and-one-typing-pass` (2026-12-14): its branch refused the
board's `__main__.bv` (an `and` of a name typed `Boolean | null`) while `npm run test` was green.
The suite (js, erlang, rust, dom, browser, opre) compiles no file of `kanban/bv`; the board's own
tests (`kanban/bv/__tests__`) run under `test:board`, which readying a compiler change doesn't run.
The board is the largest Brevity program there is, and a change to the compiler can break it
unseen.

Want: a test in the suite that builds every file of `kanban/bv` on js, erlang and rust (codegen,
and each target's own compiler: `erlc`, `cargo`), and fails naming the file and the error. Weigh its
run time: rust's cold build of the board is about 6 minutes, so codegen alone on rust, with the
cargo build elsewhere (the report, or a script readying runs), may be the right split. Decide
whether it also runs `--print` and compares targets.
