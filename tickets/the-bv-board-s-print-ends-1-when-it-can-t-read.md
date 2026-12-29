---
created: 2026-12-02
---
# Fix: the bv board's `--print` never ends when it can't read the board

From `the-bv-board-starts-and-stops-as-board-mjs-does`.

Problem: B's `--print` prints `board: not reloaded: …` and exits 1 when a read fails (B:1326), which
is right. In the bv board a failed read is a fault: the interactive board keeps what it showed and
its message line names the fault (`notes/board-faults-2026-12-02.md`), but `print!` faults before
`Process.exit`, so the process never ends.

Expect: it ends 1, as B's does. Brevity has no try/catch: this needs either the host ending an app
whose root's start faults (code 1, the fault on stderr), or a way for `print!` to see its call
failed.
