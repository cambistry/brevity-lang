---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-bv-board-s-print-ends-1-when-it-can-t-read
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

## Done

On `t/the-board-reads-and-shows-what-is-there`, commit 5b7383e05. Tests only: both problems are gone on
`main` (748ed2e87).

- A failed read: the host's read throws, which is the process's crash (`wire/wire.mjs`, decided
  in notes/board-faults-2026-12-02.md): logged, on stderr, and it ends 1, printing nothing.
- An empty `.kanban` (no columns, its `lists/` and `tickets/` empty): `aBoard` finds no board,
  "board: no board at …", and it ends 1, which the ticket allows; no crash.
- Tests (`kanban/bv/__tests__/start.test.js`): the empty `.kanban` through the harness; the
  failed read (`lists/inbox` unreadable) by spawning `wire run kanban/bv … --print`, since the
  crash path is `wire.mjs`'s, outside `start`.

### Probed

| What | Result |
|---|---|
| real `wire run kanban/bv <board> --print`, `lists/inbox` mode 000 | exit 1, `EACCES … lists/inbox` on stderr |
| the same through the test harness (`process.on` a stub) | the read's exception escapes to jest: why the test spawns |
| `--print` on a blank columns file, a list naming a missing ticket, an empty ticket, a one-word column, a ticket's front matter of one bare word | each ends 0: no actor faults |
| `start.test.js` | 10 passed |

Not found: an actor's fault (an `ex` reply) during `--print`, which is what would still hang;
none of the shapes above makes one.
