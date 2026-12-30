---
created: 2026-12-02
---
# Fix: the bv board's `--print` never ends on a failed read, and crashes on an empty `.kanban`

From `the-bv-board-starts-and-stops-as-board-mjs-does`.

Problem: B's `--print` prints `board: not reloaded: …` and exits 1 when a read fails (B:1326), which
is right. In the bv board a failed read is a fault: the interactive board keeps what it showed and
its message line names the fault (`notes/board-faults-2026-12-02.md`), but `print!` faults before
`Process.exit`, so the process never ends.

Expect: it ends 1, as B's does. Brevity has no try/catch: this needs either the host ending an app
whose root's start faults (code 1, the fault on stderr), or a way for `print!` to see its call
failed.

## From `the-board-crashes-printing-a-kanban-with-no-lists` (merged 2026-12-29)

_Fix: the board crashes printing a `.kanban` with no lists_

Found working `a-condition-refuses-a-nullable-boolean`.

Problem: `opre run kanban/bv --print active` in a checkout whose `.kanban` is missing (the board
makes `lists/` and `tickets/`, both empty) crashes, on `main` as on the branch: `opre: undefined`,
then an unhandled rejection. The first fault:

```
model/lists.bv ~Lines__lines: as Lines: got :Lines
  message op [[{"0": null, "__type": ":Lines"}], "~Lines__lines"]
```

A missing columns file read as a `Lines` of `null`, refused by its own `as`.

Expect: an empty board prints its columns, each with no cards, or says there's no board here; never
a crash.

## Merged from

- `the-board-crashes-printing-a-kanban-with-no-lists`

Each holds its own history. Title before the merge: _Fix: the bv board's `--print` never ends when it can't read the board_.
